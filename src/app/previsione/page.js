"use client"

import {
    useEffect,
    useMemo,
    useState,
} from 'react';

import {
    Bar,
    BarChart,
    CartesianGrid,
    Line,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import {
    formatCurrency,
    formatDate,
} from '@/lib/format';

// Helper functions for date range selection
function rangeBounds(range, from, to) {
    const now = new Date();
    const end = new Date(now);
    end.setHours(23, 59, 59, 999);
    let start = null;
    if (range === "7d") {
        start = new Date(now);
        start.setDate(start.getDate() - 6);
        start.setHours(0, 0, 0, 0);
    } else if (range === "30d") {
        start = new Date(now);
        start.setDate(start.getDate() - 29);
        start.setHours(0, 0, 0, 0);
    } else if (range === "month") {
        start = new Date(now.getFullYear(), now.getMonth(), 1);
    } else if (range === "year") {
        start = new Date(now.getFullYear(), 0, 1);
    } else if (range === "all") {
        start = null;
    } else if (range === "custom") {
        start = from ? new Date(from) : null;
        if (start) start.setHours(0, 0, 0, 0);
        if (to) {
            const t = new Date(to);
            t.setHours(23, 59, 59, 999);
            return { start, end: t };
        }
    }
    return { start, end };
}

function toInputDate(date) {
    if (!date) return "";
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}

export default function PrevisionePage() {
    const [tasks, setTasks] = useState([]);
    const [projects, setProjects] = useState([]);
    const [clients, setClients] = useState([]);

    useEffect(() => {
        const fetchClients = async () => {
            const response = await fetch(`/api/clients`, {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json'
                }
            })
            if (!response.ok) {
                throw new Error(`Server error: ${response.status}`)
            }
            const data = await response.json();
            setClients(data);
        }
        fetchClients();
        const fetchTasks = async () => {
            const response = await fetch(`/api/tasks`, {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json'
                }
            })
            if (!response.ok) {
                throw new Error(`Server error: ${response.status}`)
            }
            const data = await response.json();
            setTasks(data);
        }
        fetchTasks();
        const fetchProjects = async () => {
            const response = await fetch(`/api/projects`, {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json'
                }
            })
            if (!response.ok) {
                throw new Error(`Server error: ${response.status}`)
            }
            const data = await response.json();
            setProjects(data);
        }
        fetchProjects();
    }, [])

    const [range, setRange] = useState("30d");
    const [from, setFrom] = useState(() => {
        const d = new Date();
        d.setDate(d.getDate() - 29);
        return toInputDate(d);
    });

    const [to, setTo] = useState(() => {
        const d = new Date();
        return toInputDate(d);
    });

    const [idClient, setIdClient] = useState("all");
    const [idProject, setIdProject] = useState("all");

    // State for prediction points
    const [predictionPoints, setPredictionPoints] = useState([]);

    // State for new prediction point form
    const [newPointDate, setNewPointDate] = useState("");
    const [newPointValue, setNewPointValue] = useState("");

    const filteredProjects = useMemo(
        () => idClient == "all"
            ? projects
            : projects.filter((p) => p.idClient == idClient),
        [projects, idClient]
    );
    const filtered = useMemo(() => {
        const { start, end } = rangeBounds(range, from, to);
        return tasks.filter((e) => {
            const s = new Date(e.startDateTime);
            if (start && s < start)
                return false;
            if (s > end)
                return false;
            if (idClient !== "all" && e.project?.idClient !== idClient)
                return false;
            if (idProject !== "all" && e.idProject !== idProject)
                return false;
            return true;
        });
    }, [tasks, range, from, to, idClient, idProject]);

    const byDay = useMemo(() => {
        const dayMs = 24 * 60 * 60 * 1000;
        const { start, end } = rangeBounds(range, from, to);

        if (!end)
            return {
                data: [],
                projects: []
            };

        const endDate = new Date(end);
        endDate.setHours(0, 0, 0, 0);

        let startDate;
        if (start) {
            startDate = new Date(start);
        } else if (filtered.length > 0) {
            startDate = new Date(
                Math.min(...filtered.map((e) => new Date(e.startDateTime).getTime())));
        } else {
            startDate = new Date(endDate);
        }
        startDate.setHours(0, 0, 0, 0);

        const toDayKey = (value) => {
            const d = new Date(value);
            const y = String(d.getFullYear())
            const m = String(d.getMonth() + 1).padStart(2, "0");
            const day = String(d.getDate()).padStart(2, "0");
            return `${y}-${m}-${day}`;
        };

        const projectsMap = new Map();

        for (const e of filtered) {
            const projectKey = `project_${e.idProject}`;
            if (!projectsMap.has(projectKey)) {
                projectsMap.set(projectKey, {
                    key: projectKey,
                    idProject: e.idProject,
                    name: `${e.project?.client?.name ?? "—"} · ${e.project?.name ?? "—"}`,
                    color: e.project?.color ?? "#3b82f6",
                });
            }
        }

        const daysCount = Math.floor((endDate.getTime() - startDate.getTime()) / dayMs) + 1
            + (range == "all" ? 1 : 0)
            + (range == "30d" ? 1 : 0);

        const rows = Array.from({ length: daysCount }, (_, i) => {
            const current = new Date(startDate.getTime() + i * dayMs);
            const dayKey = toDayKey(current);

            const row = {
                dayKey,
                date: current.toLocaleString().slice(0, 5),
                total: 0,
            };

            for (const p of projectsMap.values()) {
                row[p.key] = 0;
            }

            return row;
        });

        const rowMap = new Map(rows.map((row) => [row.dayKey, row]));

        for (const e of filtered) {
            const dayKey = toDayKey(e.startDateTime);
            const projectKey = `project_${e.idProject}`;
            const row = rowMap.get(dayKey);

            if (!row) continue;

            const seconds = (new Date(e.endDateTime).getTime() - new Date(e.startDateTime).getTime()) / 1000;

            const hours = +(Math.max(0, seconds) / 3600).toFixed(2);

            row[projectKey] = +((row[projectKey] ?? 0) + hours).toFixed(2);
            row.total = +(row.total + hours).toFixed(2);
        }

        // Compute cumulative hours for the progressive line
        let cumulative = 0;
        const dataWithCumulative = rows.map((row) => {
            cumulative += row.total;
            return {
                ...row,
                cumulative
            };
        });

        // Build interpolated prediction values for each day
        // Sort prediction points by date
        const sortedPoints = [...predictionPoints].sort((a, b) => new Date(a.date) - new Date(b.date));

        // Create a map of dayKey -> prediction value using linear interpolation
        const predictionMap = new Map();

        if (sortedPoints.length > 0) {
            // For each day in the chart range, calculate interpolated prediction
            for (const row of dataWithCumulative) {
                const rowDate = new Date(row.dayKey + "T00:00:00");
                let predictionValue = null;

                // Find the two prediction points that bracket this day
                let beforePoint = null;
                let afterPoint = null;

                for (const pp of sortedPoints) {
                    const ppDate = new Date(pp.date);
                    ppDate.setHours(0, 0, 0, 0);
                    if (ppDate <= rowDate) {
                        beforePoint = pp;
                    } else if (!afterPoint) {
                        afterPoint = pp;
                    }
                }

                if (beforePoint && afterPoint) {
                    // Interpolate between beforePoint and afterPoint
                    const beforeDate = new Date(beforePoint.date);
                    beforeDate.setHours(0, 0, 0, 0);
                    const afterDate = new Date(afterPoint.date);
                    afterDate.setHours(0, 0, 0, 0);

                    const totalDays = (afterDate.getTime() - beforeDate.getTime()) / dayMs;
                    const daysFromBefore = (rowDate.getTime() - beforeDate.getTime()) / dayMs;

                    if (totalDays > 0) {
                        const ratio = daysFromBefore / totalDays;
                        predictionValue = beforePoint.hours + (afterPoint.hours - beforePoint.hours) * ratio;
                    } else {
                        predictionValue = beforePoint.hours;
                    }
                } else if (beforePoint) {
                    // Use the last known prediction point value
                    predictionValue = beforePoint.hours;
                } else if (afterPoint) {
                    // Before first prediction point - could use 0 or first point value
                    predictionValue = afterPoint.hours;
                }

                if (predictionValue !== null) {
                    predictionMap.set(row.dayKey, predictionValue);
                }
            }
        }

        const dataWithPrediction = dataWithCumulative.map((row) => {
            const prediction = predictionMap.get(row.dayKey);
            return {
                ...row,
                prediction: prediction !== undefined ? +prediction.toFixed(2) : null,
            };
        });

        return {
            data: dataWithPrediction,
            projects: Array.from(projectsMap.values()),
        };
    }, [filtered, predictionPoints, range, from, to]);

    return (
        <>
            <header className="flex items-center justify-between">
                <div>
                    <h1 className="text-3xl font-semibold tracking-tight">Previsione</h1>
                    <p className="text-muted-foreground mt-1">
                        Pianifica e visualizza le ore previste per progetto
                    </p>
                </div>
            </header>

            {/* Filtri */}
            <Card className="p-4 mt-4 grid gap-3 md:grid-cols-3">
                <div>
                    <Label>Periodo</Label>
                    <Select value={range} onValueChange={setRange}>
                        <SelectTrigger className="w-full">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="7d">Ultimi 7 giorni</SelectItem>
                            <SelectItem value="30d">Ultimi 30 giorni</SelectItem>
                            <SelectItem value="month">Mese corrente</SelectItem>
                            <SelectItem value="year">Anno corrente</SelectItem>
                            <SelectItem value="all">Tutto</SelectItem>
                            <SelectItem value="custom">Personalizzato</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
                <div>
                    <Label>Cliente</Label>
                    <Select
                        value={idClient}
                        onValueChange={(v) => {
                            setIdClient(v);
                            setIdProject("all");
                        }}
                    >
                        <SelectTrigger className="w-full">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">Tutti i clienti</SelectItem>
                            {clients.map((c) => (
                                <SelectItem key={c.idClient} value={c.idClient}>
                                    {c.name}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <div>
                    <Label>Progetto</Label>
                    <Select
                        value={idProject}
                        onValueChange={(v) => setIdProject(v)}
                    >
                        <SelectTrigger className="w-full">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">Tutti i progetti</SelectItem>
                            {filteredProjects.map((p) => (
                                <SelectItem key={p.idProject} value={p.idProject}>
                                    {p.name} ({formatCurrency(p.hourlyRate)})
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                {range === "custom" && (
                    <>
                        <div>
                            <Label>Da</Label>
                            <Input
                                type="date"
                                value={from}
                                onChange={(e) => setFrom(e.target.value)}
                            />
                        </div>
                        <div>
                            <Label>A</Label>
                            <Input
                                type="date"
                                value={to}
                                onChange={(e) => setTo(e.target.value)}
                            />
                        </div>
                    </>
                )}
            </Card>

            {/* Punti */}
            <Card className="p-4 mt-4">
                <div className="grid gap-3 grid-cols-2 md:grid-cols-3">
                    <div className='col-span-2 md:col-span-1'>
                        <Label>Data</Label>
                        <Input
                            type="date"
                            value={newPointDate}
                            onChange={(e) => setNewPointDate(e.target.value)}
                            placeholder="Seleziona una data"
                        />
                    </div>
                    <div>
                        <Label>Valore</Label>
                        <Input
                            type="number"
                            step="1"
                            value={newPointValue}
                            onChange={(e) => setNewPointValue(e.target.value)}
                            placeholder="Ore"
                        />
                    </div>
                    <div className="flex items-end justify-end">
                        <Button
                            className="w-full"
                            onClick={() => {
                                const newPoint = {
                                    date: newPointDate,
                                    hours: parseFloat(newPointValue)
                                };

                                setPredictionPoints(prev => [...prev, newPoint]);

                                // Reset form
                                setNewPointDate("");
                                setNewPointValue("");
                            }}
                        >
                            Aggiungi punto
                        </Button>
                    </div>
                </div>

                <div className="flex items-center justify-between mb-3">
    <h2 className="text-sm font-semibold">Punti di previsione</h2>
    <div className="flex gap-2">
        <Button
            variant="outline"
            size="sm"
            onClick={() => {
                if (predictionPoints.length === 0) return;
                const csv = "date,hours\n" + predictionPoints.map(p => `${p.date},${p.hours}`).join("\n");
                const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
                const link = document.createElement("a");
                link.href = URL.createObjectURL(blob);
                link.download = "previsione-punti.csv";
                link.click();
                URL.revokeObjectURL(link.href);
            }}
            disabled={predictionPoints.length === 0}
        >
            Esporta CSV
        </Button>
        <label className="flex items-center cursor-pointer">
            <Input
                type="file"
                accept=".csv"
                className="sr-only"
                onChange={(e) => {
                    const file = e.target.files[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = (event) => {
                        const text = event.target.result;
                        const lines = text.trim().split("\n");
                        if (lines.length < 2) return;
                        const newPoints = [];
                        for (let i = 1; i < lines.length; i++) {
                            const [date, hours] = lines[i].split(",");
                            if (date && hours !== undefined) {
                                newPoints.push({ date: date.trim(), hours: parseFloat(hours.trim()) });
                            }
                        }
                        if (newPoints.length > 0) {
                            setPredictionPoints(newPoints);
                        }
                    };
                    reader.readAsText(file);
                    e.target.value = "";
                }}
            />
            <span className="text-sm text-muted-foreground mr-2">Importa CSV</span>
        </label>
    </div>
</div>
                {predictionPoints.length === 0 ? (
                    <div className="h-24 flex items-center justify-center text-sm text-muted-foreground">
                        Nessun punto aggiunto
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full rounded-md">
                            <thead>
                                <tr className="border-b border-muted-foreground">
                                    <th className="text-left text-sm font-medium p-2">Data</th>
                                    <th className="text-left text-sm font-medium p-2">Valore</th>
                                    <th className="text-left text-sm font-medium p-2">Azioni</th>
                                </tr>
                            </thead>
                            <tbody>
                                {predictionPoints.map((point, index) => (
                                    <tr key={index} className="border-b border-border">
                                        <td className="p-2">{formatDate(point.date)}</td>
                                        <td className="p-2">{`${point.hours ?? 0}h`}</td>
                                        <td className="p-2">
                                            <Button
                                                size="default"
                                                variant="destructive"
                                                onClick={() => {
                                                    setPredictionPoints(prev => prev.filter((_, i) => i !== index));
                                                }}
                                            >
                                                Elimina
                                            </Button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </Card>

            {/* Grafico combinato Ore previste e Linea composta */}
            <Card className="mt-4 p-4">
                <h2 className="text-sm font-semibold mb-3">Ore per giorno</h2>
                {byDay.data.length === 0 ? (
                    <div className="h-64 flex items-center justify-center text-sm text-muted-foreground">
                        Nessun dato per i filtri scelti.
                    </div>
                ) : (
                    <div className="h-72">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={byDay.data} barCategoryGap="20%">
                                <CartesianGrid
                                    vertical={false}
                                    strokeDasharray="3 3"
                                    stroke="var(--border)"
                                />
                                <XAxis
                                    dataKey="date"
                                    stroke="var(--muted-foreground)"
                                    fontSize={12}
                                    minTickGap={24}
                                />
                                <YAxis
                                    stroke="var(--muted-foreground)"
                                    fontSize={12}
                                    domain={[0, "auto"]}
                                    tickFormatter={(v) => `${v}h`}
                                />
                                <Tooltip
                                    contentStyle={{
                                        background: "var(--popover)",
                                        border: "1px solid var(--border)",
                                        borderRadius: 8,
                                        color: "var(--popover-foreground)",
                                    }}
                                    formatter={(value, name) => [`${value} h`, name]}
                                />
                                {byDay.projects.map((project) => (
                                    <Bar
                                        key={project.key}
                                        dataKey={project.key}
                                        name={project.name}
                                        stackId="day"
                                        fill={project.color}
                                        radius={[0, 0, 0, 0]}
                                        maxBarSize={36}
                                    />
                                ))}
                                <Line
                                    type="monotone"
                                    dataKey="cumulative"
                                    stroke="var(--primary)"
                                    strokeWidth={2}
                                    dot={false}
                                    name="Ore progressive"
                                />
                                {predictionPoints.length > 0 && (
                                    <Line
                                        type="monotone"
                                        connectNulls
                                        dataKey="prediction"
                                        stroke="var(--destructive)"
                                        strokeWidth={2}
                                        dot={false}
                                        name="Punti prediction"
                                    />
                                )}
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                )}
            </Card>
        </>
    );
}