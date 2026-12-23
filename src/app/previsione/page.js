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

        // Initialize prediction from points before startDate
        let initialPrediction = 0;
        for (const pp of predictionPoints) {
            const ppDate = new Date(pp.date);
            if (startDate && ppDate < startDate)
                initialPrediction += pp.hours
        }

        // Build prediction-carrying data, starting from initialPrediction
        let prediction = initialPrediction;
        const dataWithPrediction = dataWithCumulative.map((row) => {
            const pp = predictionPoints.find(
                (p) => toDayKey(p.date) === row.dayKey
            );
            if (pp)
                prediction = prediction + pp.hours;

            return {
                ...row,
                prediction,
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

                <h2 className="text-sm font-semibold mb-3">Punti di previsione</h2>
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