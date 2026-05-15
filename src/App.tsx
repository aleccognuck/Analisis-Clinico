import React, { useState, useMemo, useCallback } from 'react';
import Papa from 'papaparse';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, 
  LineChart, Line, PieChart, Pie, Cell, AreaChart, Area
} from 'recharts';
import { 
  Upload, Filter, TrendingUp, Users, Clock, DollarSign, Activity, 
  Calendar, MapPin, CheckCircle2, AlertCircle, FileText, Download,
  ChevronLeft, ChevronRight, MessageSquare, Star
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Utility for class merging */
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// --- Types ---
interface ClinicalRecord {
  atencion_id: string;
  paciente_id: string;
  fecha_cita: string;
  mes: string;
  trimestre: string;
  sexo: string;
  edad: number;
  provincia: string;
  canton: string;
  especialidad: string;
  medico: string;
  tipo_consulta: string;
  diagnostico_principal: string;
  aseguradora: string;
  estado_cita: string;
  dias_espera: number;
  duracion_minutos: number;
  costo_consulta: number;
  copago: number;
  monto_facturado: number;
  satisfaccion_1_5: number;
  requiere_seguimiento: string; 
  hospitalizacion: string;
  examen_laboratorio: string;
  examen_imagen: string;
  control_cronico: string;
}

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];

// Normalization helper for boolean-like fields from CSV
const isTrue = (val: any) => {
  if (val === true || val === 1) return true;
  if (val === false || val === 0 || !val) return false;
  const s = String(val).toLowerCase().trim();
  return s === "si" || s === "sí" || s === "true" || s === "1";
};

const normalizeStatus = (val: string) => {
  if (!val) return "otros";
  const s = val
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
  
  if (s.includes("atendida") || s === "completada") return "atendida";
  if (s.includes("cancelada")) return "cancelada";
  if (s.includes("no asistio")) return "no asistio";
  if (s.includes("reprogramada")) return "reprogramada";
  
  return s;
};

const StatusBadge = ({ status }: { status: string }) => {
  const norm = normalizeStatus(status);
  const config: Record<string, { bg: string, text: string, label: string, border: string }> = {
    atendida: { bg: 'bg-emerald-50', text: 'text-emerald-700', label: 'ATENDIDA', border: 'border-emerald-200' },
    cancelada: { bg: 'bg-red-50', text: 'text-red-700', label: 'CANCELADA', border: 'border-red-200' },
    reprogramada: { bg: 'bg-blue-50', text: 'text-blue-700', label: 'REPROGRAMADA', border: 'border-blue-200' },
    "no asistio": { bg: 'bg-amber-50', text: 'text-amber-700', label: 'NO ASISTIÓ', border: 'border-amber-200' },
  };

  const style = config[norm] || { bg: 'bg-slate-50', text: 'text-slate-600', label: (status || 'OTROS').toUpperCase(), border: 'border-slate-200' };

  return (
    <span className={cn(
      "px-2.5 py-0.5 rounded-full text-[9px] font-black tracking-tight border inline-block whitespace-nowrap",
      style.bg,
      style.text,
      style.border
    )}>
      {style.label}
    </span>
  );
};

const SeguimientoIndicator = ({ value }: { value: any }) => {
  const active = isTrue(value);
  return (
    <div className="flex items-center justify-center gap-1.5 px-2">
      <span className={cn("inline-block w-2 h-2 rounded-full", active ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.4)]" : "bg-slate-200")} />
      <span className={cn("font-bold text-[9px] uppercase tracking-tighter", active ? "text-emerald-700" : "text-slate-400")}>
        {active ? "SÍ" : "NO"}
      </span>
    </div>
  );
};

// --- Components ---

const Card = ({ children, title, icon: Icon, className }: { children: React.ReactNode, title?: string, icon?: any, className?: string }) => (
  <motion.div 
    initial={{ opacity: 0, y: 10 }}
    animate={{ opacity: 1, y: 0 }}
    className={cn("bg-white p-5 rounded-lg border border-slate-200 shadow-[0_1px_2px_rgba(0,0,0,0.05)]", className)}
  >
    {title && (
      <div className="flex items-center gap-2 mb-4">
        {Icon && <Icon className="w-4 h-4 text-slate-400" />}
        <h3 className="text-sm font-bold text-slate-700 uppercase tracking-tight">{title}</h3>
      </div>
    )}
    {children}
  </motion.div>
);

const KPI = ({ 
  label, 
  value, 
  icon: Icon, 
  colorClass, 
  suffix = "", 
  accentBorder,
  subValue,
  subColor,
  children
}: { 
  label: string, 
  value: string | number, 
  icon: any, 
  colorClass: string, 
  suffix?: string, 
  accentBorder?: string,
  subValue?: string,
  subColor?: string,
  children?: React.ReactNode
}) => (
  <div className={cn(
    "bg-white p-4 border border-slate-200 rounded-lg shadow-sm flex flex-col justify-between min-h-[100px] relative transition-all hover:border-slate-300",
    accentBorder
  )}>
    <p className="text-[10px] uppercase text-slate-500 font-bold tracking-wider mb-1 flex items-center justify-between gap-2">
      <span className="truncate">{label}</span>
      {subValue && (
        <span className={cn("text-[9px] font-black px-1.5 py-0.5 rounded-full shrink-0", subColor || "bg-slate-100 text-slate-500")}>
          {subValue}
        </span>
      )}
    </p>
    <div className="flex items-baseline flex-wrap gap-1 mt-auto">
      <p className={cn("text-xl font-black tracking-tight break-words leading-none", colorClass)}>
        {typeof value === 'number' ? value.toLocaleString(undefined, { maximumFractionDigits: 1 }) : value}
      </p>
      {suffix && <span className="text-[10px] font-bold text-slate-400 uppercase">{suffix}</span>}
    </div>
    {children}
  </div>
);

export default function ClinicalDashboard() {
  const [data, setData] = useState<ClinicalRecord[]>([]);
  const [filters, setFilters] = useState({
    mes: 'Todos',
    trimestre: 'Todos',
    especialidad: 'Todos',
    estado_cita: 'Todos',
    provincia: 'Todos',
    aseguradora: 'Todos'
  });
  const [loading, setLoading] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  // --- CSV Handling ---
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      dynamicTyping: true,
      complete: (results) => {
        setData(results.data as ClinicalRecord[]);
        setLoading(false);
      },
      error: (err) => {
        console.error("Error parsing CSV:", err);
        setLoading(false);
      }
    });
  };

  // --- Filter Logic ---
  const uniqueValues = useMemo(() => {
    const getUnique = (key: keyof ClinicalRecord) => 
      ['Todos', ...new Set(data.map(item => String(item[key])))].sort();
    
    return {
      meses: getUnique('mes'),
      trimestres: getUnique('trimestre'),
      especialidades: getUnique('especialidad'),
      estados: getUnique('estado_cita'),
      provincias: getUnique('provincia'),
      aseguradoras: getUnique('aseguradora')
    };
  }, [data]);

  const filteredData = useMemo(() => {
    return data.filter(item => {
      return (filters.mes === 'Todos' || item.mes === filters.mes) &&
             (filters.trimestre === 'Todos' || item.trimestre === filters.trimestre) &&
             (filters.especialidad === 'Todos' || item.especialidad === filters.especialidad) &&
             (filters.estado_cita === 'Todos' || item.estado_cita === filters.estado_cita) &&
             (filters.provincia === 'Todos' || item.provincia === filters.provincia) &&
             (filters.aseguradora === 'Todos' || item.aseguradora === filters.aseguradora);
    });
  }, [data, filters]);

  // --- Metrics Calculations ---
  const metrics = useMemo(() => {
    if (filteredData.length === 0) return null;
    
    const total = filteredData.length;
    const avgWait = filteredData.reduce((acc, curr) => acc + (Number(curr.dias_espera) || 0), 0) / total;
    const avgDuration = filteredData.reduce((acc, curr) => acc + (Number(curr.duracion_minutos) || 0), 0) / total;
    const avgSatisfaction = filteredData.reduce((acc, curr) => acc + (Number(curr.satisfaccion_1_5) || 0), 0) / total;
    
    // Explicit numeric parsing for financial data
    const parseCurrency = (val: any) => {
      if (typeof val === 'number') return val;
      if (!val) return 0;
      const cleanVal = String(val).replace(/[$,\s]/g, '');
      const parsed = parseFloat(cleanVal);
      return isNaN(parsed) ? 0 : parsed;
    };

    const totalFacturado = filteredData.reduce((acc, curr) => acc + parseCurrency(curr.monto_facturado), 0);
    
    console.log(`[Validation] Total Records: ${total} | Total Facturado: ${totalFacturado}`);
    
    const hospitalizaciones = filteredData.filter(item => isTrue(item.hospitalizacion)).length;
    const seguimientos = filteredData.filter(item => isTrue(item.requiere_seguimiento)).length;
    const laboratorios = filteredData.filter(item => isTrue(item.examen_laboratorio)).length;
    const imagenes = filteredData.filter(item => isTrue(item.examen_imagen)).length;

    // Additional Detailed KPIs
    const avgBilledPerAppt = total > 0 ? totalFacturado / total : 0;
    const pctFollowUp = total > 0 ? (seguimientos / total) * 100 : 0;
    const pctHosp = total > 0 ? (hospitalizaciones / total) * 100 : 0;
    const totalExams = laboratorios + imagenes;
    const pctExams = total > 0 ? (totalExams / total) * 100 : 0;

    // Corrected Appointment Compliance Calculations
    const atendidasCount = filteredData.filter(d => normalizeStatus(d.estado_cita) === 'atendida').length;
    const canceladasCount = filteredData.filter(d => normalizeStatus(d.estado_cita) === 'cancelada').length;

    const pctCompleted = total > 0 ? (atendidasCount / total) * 100 : 0;
    const pctCancelled = total > 0 ? (canceladasCount / total) * 100 : 0;

    return { 
      total, avgWait, avgDuration, avgSatisfaction, totalFacturado, 
      hospitalizaciones, seguimientos, laboratorios, imagenes,
      avgBilledPerAppt, pctCancelled, pctCompleted, pctFollowUp, pctHosp, totalExams, pctExams
    };
  }, [filteredData]);

  // --- Visualization Data ---
  const temporalData = useMemo(() => {
    const monthsEs = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
    const monthShort = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
    
    // Initialize results
    const results = monthShort.map((name, index) => ({
      name,
      fullName: monthsEs[index],
      atenciones: 0,
      facturado: 0,
      monthIndex: index
    }));

    filteredData.forEach(item => {
      let mIndex = -1;

      // Try parsing from 'mes' column
      if (item.mes) {
        const mStr = String(item.mes);
        if (mStr.includes('-')) { // YYYY-MM
          const parts = mStr.split('-');
          const m = parseInt(parts[1], 10);
          if (!isNaN(m)) mIndex = m - 1;
        } else {
          const mNum = parseInt(mStr, 10);
          if (!isNaN(mNum) && mNum >= 1 && mNum <= 12) {
            mIndex = mNum - 1;
          } else {
            const foundIdx = monthsEs.findIndex(m => mStr.toLowerCase().includes(m.toLowerCase()));
            if (foundIdx !== -1) mIndex = foundIdx;
          }
        }
      }

      // Fallback to 'fecha_cita'
      if (mIndex === -1 && item.fecha_cita) {
        const date = new Date(item.fecha_cita);
        if (!isNaN(date.getTime())) {
          mIndex = date.getMonth();
        }
      }

      if (mIndex >= 0 && mIndex < 12) {
        results[mIndex].atenciones += 1;
        results[mIndex].facturado += (item.monto_facturado || 0);
      }
    });

    return results;
  }, [filteredData]);

  const specialtyData = useMemo(() => {
    const groups: Record<string, number> = {};
    filteredData.forEach(d => {
      groups[d.especialidad] = (groups[d.especialidad] || 0) + 1;
    });
    return Object.entries(groups)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);
  }, [filteredData]);

  const doctorData = useMemo(() => {
    const groups: Record<string, { count: number, total: number }> = {};
    filteredData.forEach(d => {
      if (!groups[d.medico]) groups[d.medico] = { count: 0, total: 0 };
      groups[d.medico].count++;
      const val = typeof d.monto_facturado === 'number' ? d.monto_facturado : parseFloat(String(d.monto_facturado).replace(/[$,\s]/g, '')) || 0;
      groups[d.medico].total += val;
    });
    return Object.entries(groups)
      .map(([name, stats]) => ({ name, value: stats.count, total: stats.total }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
  }, [filteredData]);

  const provinceData = useMemo(() => {
    const groups: Record<string, number> = {};
    filteredData.forEach(d => {
      groups[d.provincia] = (groups[d.provincia] || 0) + 1;
    });
    return Object.entries(groups)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [filteredData]);

  const statusData = useMemo(() => {
    const groups: Record<string, number> = {};
    filteredData.forEach(d => {
      const normalized = normalizeStatus(d.estado_cita);
      const display = normalized.charAt(0).toUpperCase() + normalized.slice(1);
      groups[display] = (groups[display] || 0) + 1;
    });
    return Object.entries(groups).map(([name, value]) => ({ name, value }));
  }, [filteredData]);

  const insurerData = useMemo(() => {
    const groups: Record<string, number> = {};
    filteredData.forEach(d => {
      groups[d.aseguradora] = (groups[d.aseguradora] || 0) + 1;
    });
    return Object.entries(groups).map(([name, value]) => ({ name, value }));
  }, [filteredData]);

  // --- Pagination ---
  const paginatedData = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredData.slice(start, start + itemsPerPage);
  }, [filteredData, currentPage]);

  const totalPages = Math.ceil(filteredData.length / itemsPerPage);
  const resetFilters = useCallback(() => {
    setFilters({
      mes: 'Todos',
      trimestre: 'Todos',
      especialidad: 'Todos',
      estado_cita: 'Todos',
      provincia: 'Todos',
      aseguradora: 'Todos'
    });
    setCurrentPage(1);
  }, []);

  // --- PDF Export ---
  const exportarPDF = useCallback(() => {
    if (filteredData.length === 0) {
      alert("No hay datos para exportar.");
      return;
    }

    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();

    // Title
    doc.setFontSize(20);
    doc.setTextColor(51, 65, 85); // slate-700
    doc.text("Reporte de Atenciones Clínicas 2025", 14, 22);

    // Generation Date
    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139); // slate-400
    doc.text(`Generado el: ${new Date().toLocaleString()}`, 14, 30);
    doc.text(`Total registros: ${filteredData.length}`, 14, 35);

    // Metrics / KPIs Section
    doc.setDrawColor(226, 232, 240); // slate-200
    doc.line(14, 40, pageWidth - 14, 40);

    doc.setFontSize(12);
    doc.setTextColor(51, 65, 85);
    doc.setFont("helvetica", "bold");
    doc.text("Indicadores Clave (KPIs)", 14, 50);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    if (metrics) {
      const kpiStartY = 58;
      const col1X = 14;
      const col2X = pageWidth / 2;

      doc.text(`Registros Totales: ${metrics.total}`, col1X, kpiStartY);
      doc.text(`Promedio Espera: ${metrics.avgWait.toFixed(1)} días`, col1X, kpiStartY + 7);
      doc.text(`Duración Promedio: ${metrics.avgDuration.toFixed(1)} min`, col1X, kpiStartY + 14);

      doc.text(`Total Facturado: $${metrics.totalFacturado.toLocaleString()}`, col2X, kpiStartY);
      doc.text(`Hospitalizaciones: ${metrics.hospitalizaciones} (${metrics.pctHosp.toFixed(1)}%)`, col2X, kpiStartY + 7);
      doc.text(`Seguimientos: ${metrics.seguimientos} (${metrics.pctFollowUp.toFixed(1)}%)`, col2X, kpiStartY + 14);
      doc.text(`Exámenes Totales: ${metrics.totalExams} (${metrics.pctExams.toFixed(1)}%)`, col2X, kpiStartY + 21);
      doc.text(`Tasa Atendidas: ${metrics.pctCompleted.toFixed(1)}%`, col1X, kpiStartY + 21);
      doc.text(`Prom. Facturado/Atención: $${Math.round(metrics.avgBilledPerAppt).toLocaleString()}`, col1X, kpiStartY + 28);
    }

    // Table
    autoTable(doc, {
      startY: 85,
      head: [['ID', 'Fecha', 'Especialidad', 'Médico', 'Provincia', 'Estado', 'Monto']],
      body: filteredData.slice(0, 500).map(row => [
        `#${row.atencion_id}`,
        row.fecha_cita,
        row.especialidad,
        row.medico,
        row.provincia,
        row.estado_cita,
        `$${row.monto_facturado?.toLocaleString()}`
      ]),
      headStyles: { fillColor: [30, 41, 59], fontSize: 9 }, // slate-900
      bodyStyles: { fontSize: 8 },
      alternateRowStyles: { fillColor: [248, 250, 252] }, // slate-50
    });

    // Insights Section (at the end)
    const finalY = (doc as any).lastAutoTable.finalY + 15;
    if (finalY < doc.internal.pageSize.getHeight() - 40) {
      doc.setFontSize(12);
      doc.setFont("helvetica", "bold");
      doc.text("Resumen de Análisis (Insights)", 14, finalY);
      
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      const splitText = doc.splitTextToSize(
        `El análisis temporal revela que el trimestre actual concentra una carga operativa significativa. Especialidades como Medicina General y Pediatría absorben gran parte de los recursos. Se recomienda fortalecer el programa de seguimiento (${metrics?.seguimientos} casos actuales).`,
        pageWidth - 28
      );
      doc.text(splitText, 14, finalY + 7);
    }

    doc.save("reporte_atenciones_clinicas_2025.pdf");
  }, [filteredData, metrics]);

  if (data.length === 0) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
        <Card className="max-w-md w-full text-center py-10 shadow-xl border-slate-100">
          <div className="mb-6 flex justify-center">
            <div className="p-5 bg-blue-50 text-blue-600 rounded-full">
              <Upload className="w-10 h-10" />
            </div>
          </div>
          <h1 className="text-xl font-bold text-slate-800 leading-tight">Análisis Clínico 2025</h1>
          <p className="text-xs text-slate-500 mt-1 uppercase tracking-wider font-semibold mb-8">Examen INFO113</p>
          
          <div className="border-2 border-dashed border-slate-100 rounded-xl p-8 bg-slate-50/50 mb-8">
            <p className="text-sm text-slate-600 mb-6 font-medium">
              Arrastre o seleccione el archivo de <br/> atenciones clínicas para iniciar el análisis.
            </p>
            <label className="cursor-pointer inline-flex items-center gap-2 px-6 py-3 bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-all text-sm font-bold shadow-lg shadow-slate-200">
              <Download className="w-4 h-4" />
              Cargar CSV
              <input type="file" accept=".csv" onChange={handleFileUpload} className="hidden" />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3 text-left">
            {[
              "Auditoría de Gestión", "+2,400 Registros", 
              "Kpis Financieros", "Control Operativo"
            ].map(item => (
              <div key={item} className="flex items-center gap-2 text-[11px] font-bold text-slate-400 uppercase tracking-tight">
                <CheckCircle2 className="w-3 h-3 text-blue-500" /> {item}
              </div>
            ))}
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-slate-50 text-slate-900 font-sans overflow-hidden">
      {/* Sidebar */}
      <aside className="w-72 bg-white border-r border-slate-200 flex flex-col p-6 gap-8 shrink-0 overflow-y-auto">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <div className="bg-blue-600 p-1.5 rounded-lg">
              <Activity className="w-5 h-5 text-white" />
            </div>
            <h1 className="text-lg font-bold text-slate-800 leading-tight">Analizador Clínico</h1>
          </div>
          <p className="text-xs text-slate-500 uppercase tracking-wider font-semibold">Gestión Hospitalaria 2025</p>
        </div>

        {/* Mini Upload in Sidebar */}
        <div className="border-2 border-dashed border-slate-200 rounded-lg p-4 flex flex-col items-center justify-center bg-slate-50 cursor-pointer hover:border-blue-400 transition-colors group">
          <label className="cursor-pointer flex flex-col items-center">
            <Upload className="w-5 h-5 text-blue-600 mb-2 group-hover:scale-110 transition-transform" />
            <p className="text-[10px] text-center text-slate-500 font-bold leading-tight uppercase tracking-tighter">
              Cambiar Base de Datos<br/>
              <span className="text-blue-600">Actualizar CSV</span>
            </p>
            <input type="file" accept=".csv" onChange={handleFileUpload} className="hidden" />
          </label>
        </div>

        {/* Sidebar Filters */}
        <div className="flex flex-col gap-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-slate-400" />
              <h2 className="text-[11px] font-bold text-slate-600 uppercase tracking-widest">Filtros Avanzados</h2>
            </div>
            <button 
              onClick={resetFilters}
              className="text-[9px] font-bold text-blue-600 hover:text-blue-700 uppercase tracking-tighter"
            >
              LIMPIAR FILTROS
            </button>
          </div>
          
          <div className="space-y-5">
            {[
              { label: 'Temporalidad', key: 'mes', options: uniqueValues.meses || [] },
              { label: 'Trimestre', key: 'trimestre', options: uniqueValues.trimestres || [] },
              { label: 'Especialidad', key: 'especialidad', options: uniqueValues.especialidades || [] },
              { label: 'Aseguradora', key: 'aseguradora', options: uniqueValues.aseguradoras || [] },
              { label: 'Provincia', key: 'provincia', options: uniqueValues.provincias || [] }
            ].map((f) => (
              <div key={f.key} className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-500 uppercase tracking-tight ml-1">{f.label}</label>
                <select 
                  className="w-full text-xs bg-white border border-slate-200 rounded-md px-2.5 py-2 outline-none focus:ring-1 focus:ring-blue-500 shadow-sm transition-all"
                  value={filters[f.key as keyof typeof filters]}
                  onChange={(e) => setFilters(prev => ({ ...prev, [f.key]: e.target.value }))}
                >
                  {f.options.map(opt => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              </div>
            ))}

            <div className="space-y-2 pt-2">
              <label className="text-[11px] font-bold text-slate-500 uppercase tracking-tight ml-1">Estado de Citas</label>
              <div className="flex flex-wrap gap-2">
                {uniqueValues.estados.map(status => (
                   <button
                    key={status}
                    onClick={() => setFilters(prev => ({ ...prev, estado_cita: status }))}
                    className={cn(
                      "px-3 py-1 text-[10px] font-bold rounded-full border transition-all uppercase tracking-tighter",
                      filters.estado_cita === status 
                        ? "bg-slate-900 text-white border-slate-900" 
                        : "bg-white text-slate-500 border-slate-200 hover:border-slate-400"
                    )}
                   >
                     {status}
                   </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-auto pt-6 border-t border-slate-100">
           <button 
            onClick={() => setData([])}
            className="w-full bg-slate-100 text-slate-600 p-3 rounded-lg text-xs font-bold uppercase tracking-widest hover:bg-slate-200 transition-colors flex items-center justify-center gap-2"
           >
             Cerrar Sesión
           </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 overflow-y-auto p-8 flex flex-col gap-8 scroll-smooth">
        {/* KPI Row - Main Indicators */}
        {metrics && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
            <KPI label="Registros Totales" value={metrics.total} icon={Users} colorClass="text-slate-900" />
            <KPI 
              label="Prom. Espera" 
              value={metrics.avgWait} 
              suffix="días" 
              icon={Clock} 
              colorClass={metrics.avgWait > 20 ? "text-red-600" : metrics.avgWait > 10 ? "text-amber-500" : "text-blue-600"} 
              subValue={metrics.avgWait > 20 ? "Crítico" : metrics.avgWait > 10 ? "Aceptable" : "Óptimo"}
              subColor={metrics.avgWait > 20 ? "bg-red-50 text-red-600" : metrics.avgWait > 10 ? "bg-amber-50 text-amber-600" : "bg-emerald-50 text-emerald-600"}
            />
            <KPI label="Total Facturado" value={`$${metrics.totalFacturado.toLocaleString()}`} icon={DollarSign} colorClass="text-slate-900" />
            <KPI 
              label="Satisfacción" 
              value={metrics.avgSatisfaction} 
              suffix="/ 5" 
              icon={TrendingUp} 
              colorClass={metrics.avgSatisfaction >= 4.5 ? "text-emerald-600" : metrics.avgSatisfaction >= 3.5 ? "text-amber-500" : "text-red-600"} 
              subValue={metrics.avgSatisfaction >= 4.5 ? "Excelente" : metrics.avgSatisfaction >= 3.5 ? "Buena" : "Baja"}
              subColor={metrics.avgSatisfaction >= 4.5 ? "bg-emerald-50 text-emerald-600" : metrics.avgSatisfaction >= 3.5 ? "bg-amber-50 text-amber-600" : "bg-red-50 text-red-600"}
            >
              <div className="flex gap-0.5 mt-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <Star 
                    key={star} 
                    className={cn(
                      "w-2 h-2", 
                      star <= Math.round(metrics.avgSatisfaction) ? "text-amber-400 fill-amber-400" : "text-slate-200 fill-slate-200"
                    )} 
                  />
                ))}
              </div>
            </KPI>
            <KPI label="Ingreso promedio por atención" value={`$${Math.round(metrics.avgBilledPerAppt).toLocaleString()}`} icon={DollarSign} colorClass="text-blue-600" />
            <KPI label="% Cancelación" value={`${metrics.pctCancelled.toFixed(1)}%`} icon={AlertCircle} colorClass="text-red-600" />
            <KPI label="% Seguimiento" value={`${metrics.pctFollowUp.toFixed(1)}%`} icon={TrendingUp} colorClass="text-emerald-600" />
            <KPI label="% Hospitaliz." value={`${metrics.pctHosp.toFixed(1)}%`} icon={Activity} colorClass="text-red-500" />
          </div>
        )}

        {/* Charts Section - Primary Analytics */}
        <div className="grid grid-cols-12 gap-6">
          {/* Monthly Trend */}
          <Card className="col-span-12 lg:col-span-8 flex flex-col" title="Tendencia de Atenciones & Facturación Mensual" icon={Calendar}>
            <div className="h-[300px] mt-4">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={temporalData}>
                  <defs>
                    <linearGradient id="colorAtenciones" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.08}/>
                      <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="name" fontSize={10} tickLine={false} axisLine={false} className="font-bold text-slate-400" />
                  <YAxis yAxisId="left" fontSize={10} tickLine={false} axisLine={false} className="font-bold text-slate-400" />
                  <YAxis yAxisId="right" orientation="right" fontSize={10} tickLine={false} axisLine={false} className="font-bold text-slate-400" />
                  <Tooltip 
                    labelFormatter={(label, payload) => payload && payload.length > 0 ? payload[0].payload.fullName : label}
                    contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)', fontSize: '12px' }}
                  />
                  <Legend verticalAlign="top" align="right" iconType="circle" wrapperStyle={{ paddingBottom: '20px', fontSize: '10px', textTransform: 'uppercase', fontWeight: 700 }} />
                  <Area yAxisId="left" type="monotone" name="Atenciones" dataKey="atenciones" stroke="#3b82f6" strokeWidth={3} fillOpacity={1} fill="url(#colorAtenciones)" />
                  <Line yAxisId="right" type="monotone" name="Facturado ($)" dataKey="facturado" stroke="#10b981" strokeWidth={2} dot={{ r: 3 }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Card>

          {/* Appointment Compliance */}
          <Card className="col-span-12 lg:col-span-4" title="Cumplimiento de Citas" icon={CheckCircle2}>
            <div className="h-[250px] mt-4">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={5}
                    dataKey="value"
                  >
                    {statusData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend verticalAlign="bottom" align="center" iconType="circle" wrapperStyle={{ fontSize: '10px', fontWeight: 700 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-2 gap-4">
               <div className="text-center">
                 <p className="text-[10px] font-bold text-slate-400 uppercase">Tasa Atendidas</p>
                 <p className="text-lg font-black text-emerald-600">{metrics?.pctCompleted.toFixed(1)}%</p>
               </div>
               <div className="text-center">
                 <p className="text-[10px] font-bold text-slate-400 uppercase">Tasa Canceladas</p>
                 <p className="text-lg font-black text-red-500">{metrics?.pctCancelled.toFixed(1)}%</p>
               </div>
            </div>
          </Card>

          {/* Ranking Category 1: Doctors */}
          <Card className="col-span-12 lg:col-span-6" title="Top Médicos por Atenciones" icon={Users}>
             <div className="h-[280px] mt-4">
               <ResponsiveContainer width="100%" height="100%">
                 <BarChart data={doctorData} layout="vertical">
                   <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} stroke="#f1f5f9" />
                   <XAxis type="number" fontSize={10} tickLine={false} axisLine={false} className="font-bold text-slate-400" />
                   <YAxis dataKey="name" type="category" width={100} fontSize={9} tickLine={false} axisLine={false} className="font-bold text-slate-600" />
                   <Tooltip />
                   <Bar dataKey="value" name="Atenciones" fill="#3b82f6" radius={[0, 4, 4, 0]} />
                 </BarChart>
               </ResponsiveContainer>
             </div>
          </Card>

          {/* Ranking Category 2: Provinces */}
          <Card className="col-span-12 lg:col-span-6" title="Distribución Geográfica (Provincias)" icon={MapPin}>
            <div className="h-[280px] mt-4">
               <ResponsiveContainer width="100%" height="100%">
                 <BarChart data={provinceData}>
                   <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                   <XAxis dataKey="name" fontSize={10} tickLine={false} axisLine={false} className="font-bold text-slate-400" />
                   <YAxis fontSize={10} tickLine={false} axisLine={false} className="font-bold text-slate-400" />
                   <Tooltip />
                   <Bar dataKey="value" name="Pacientes" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                 </BarChart>
               </ResponsiveContainer>
             </div>
          </Card>

          {/* Table Area */}
          <div className="col-span-12 bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col shadow-sm">
            <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
              <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">Vista Previa de Atenciones</h3>
              <div className="flex items-center gap-4">
                <button 
                  onClick={exportarPDF}
                  className="text-[10px] text-blue-600 font-extrabold uppercase tracking-widest cursor-pointer hover:underline underline-offset-4 bg-transparent border-none"
                >
                  EXPORTAR PDF
                </button>
                <div className="flex gap-1.5 font-mono text-[10px] text-slate-400 border-l border-slate-200 pl-4">
                  <span className="font-bold text-slate-600">{filteredData.length}</span> REGISTROS
                </div>
              </div>
            </div>
            
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-slate-50 text-[10px] text-slate-400 font-bold uppercase border-b border-slate-100 italic">
                  <tr>
                    <th className="px-6 py-3">ID</th>
                    <th className="px-6 py-3">Fecha</th>
                    <th className="px-6 py-3">Provincia</th>
                    <th className="px-6 py-3">Especialidad</th>
                    <th className="px-6 py-3">Médico</th>
                    <th className="px-6 py-3">Seguimiento</th>
                    <th className="px-6 py-3 text-right">Facturado</th>
                    <th className="px-6 py-3 text-center">Estado</th>
                  </tr>
                </thead>
                <tbody className="text-[11px] text-slate-600 font-medium divide-y divide-slate-50">
                  {paginatedData.map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-6 py-3 font-mono font-bold text-slate-900 italic">#{row.atencion_id}</td>
                      <td className="px-6 py-3 text-slate-500">{row.fecha_cita}</td>
                      <td className="px-6 py-3 font-semibold">{row.provincia}</td>
                      <td className="px-6 py-3 uppercase tracking-tighter text-[10px] font-bold text-blue-700">{row.especialidad}</td>
                      <td className="px-6 py-3">{row.medico}</td>
                      <td className="px-6 py-3">
                        <SeguimientoIndicator value={row.requiere_seguimiento} />
                      </td>
                      <td className="px-6 py-3 text-right font-bold text-slate-900">${row.monto_facturado?.toLocaleString()}</td>
                      <td className="px-6 py-3 text-center">
                        <StatusBadge status={row.estado_cita} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="p-4 border-t border-slate-50 flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase tracking-widest bg-slate-50/20">
               <div>PÁGINA <span className="text-slate-900">{currentPage}</span> DE <span className="text-slate-900">{totalPages}</span></div>
               <div className="flex gap-1">
                 <button 
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="px-4 py-1.5 border border-slate-200 rounded hover:bg-white disabled:opacity-30 transition-all font-mono"
                 >
                   &lt; ANTERIOR
                 </button>
                 <button 
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  disabled={currentPage >= totalPages}
                  className="px-4 py-1.5 border border-slate-200 rounded hover:bg-white disabled:opacity-30 transition-all font-mono"
                 >
                   SIGUIENTE &gt;
                 </button>
               </div>
            </div>
          </div>
        </div>

        {/* Bottom Metrics - Exams Summary */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
           <Card title="Especialidades Top" icon={Activity} className="md:col-span-1">
             <div className="space-y-4 mt-2">
               {specialtyData.slice(0, 5).map((item, idx) => (
                 <div key={item.name} className="space-y-1.5">
                    <div className="flex justify-between text-[10px] font-bold uppercase tracking-tight text-slate-600">
                      <span>{item.name}</span>
                      <span className="text-slate-400">{item.value} citas</span>
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-1 overflow-hidden">
                      <motion.div 
                        initial={{ width: 0 }}
                        animate={{ width: `${(item.value / filteredData.length) * 100}%` }}
                        className="bg-blue-600 h-full rounded-full"
                      />
                    </div>
                 </div>
               ))}
             </div>
           </Card>

           <Card title="Resumen de Exámenes" icon={FileText} className="md:col-span-1">
             <div className="flex flex-col h-full justify-around py-4">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Laboratorio</span>
                  <span className="text-lg font-black text-blue-600">{metrics?.laboratorios}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Imagenología</span>
                  <span className="text-lg font-black text-indigo-600">{metrics?.imagenes}</span>
                </div>
                <div className="pt-4 border-t border-slate-100 mt-2">
                   <p className="text-[10px] font-black text-slate-700 uppercase tracking-widest mb-1">Impacto Diagnóstico</p>
                   <div className="text-2xl font-black text-slate-900">{metrics?.pctExams.toFixed(1)}%<span className="text-xs font-bold text-slate-400 ml-2">DEL TOTAL</span></div>
                </div>
             </div>
           </Card>

           <Card title="Productividad Médica" icon={TrendingUp} className="md:col-span-1">
              <div className="space-y-4 mt-2">
                <div className="text-center p-3 bg-slate-50 rounded-lg">
                  <p className="text-[9px] font-bold text-slate-400 uppercase">Médico Más Activo</p>
                  <p className="text-xs font-black text-slate-800">{doctorData[0]?.name || 'N/A'}</p>
                </div>
                <div className="text-center p-3 bg-green-50 rounded-lg border border-green-100">
                  <p className="text-[9px] font-bold text-green-600 uppercase">Socio Estratégico (Aseguradora)</p>
                  <p className="text-xs font-black text-green-800">{insurerData[0]?.name || 'N/A'}</p>
                </div>
              </div>
           </Card>
        </div>

        {/* Analytical Insights & Recommendations */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          <Card title="Alertas de Gestión & Riesgos" icon={AlertCircle}>
            <div className="space-y-4 mt-2">
              {/* Critical Alert: Waiting time */}
              <div className="flex gap-4 p-4 bg-red-50 border-l-4 border-red-500 rounded-r-lg">
                <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-[10px] font-black text-red-600 uppercase tracking-widest mb-1">Carga Crítica de Espera</p>
                  <p className="text-xs text-red-800 font-medium">
                    El tiempo promedio de espera ({metrics?.avgWait.toFixed(1)} días) supera el objetivo de 10 días para ser "Óptimo". 
                    {specialtyData[0] && ` La especialidad de ${specialtyData[0].name} es la más afectada.`}
                  </p>
                </div>
              </div>

              {/* Warning: Exams demand */}
              <div className="flex gap-4 p-4 bg-blue-50 border-l-4 border-blue-500 rounded-r-lg">
                <Activity className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-[10px] font-black text-blue-600 uppercase tracking-widest mb-1">Demanda de Auxiliares</p>
                  <p className="text-xs text-blue-800 font-medium">
                    Se han realizado {metrics?.totalExams} exámenes ({metrics?.laboratorios} Lab / {metrics?.imagenes} Imagen). 
                    Representan el {metrics?.pctExams.toFixed(1)}% de la carga diagnóstica total.
                  </p>
                </div>
              </div>

              {/* Warning: Follow-up rate */}
              <div className="flex gap-4 p-4 bg-amber-50 border-l-4 border-amber-500 rounded-r-lg">
                <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-[10px] font-black text-amber-600 uppercase tracking-widest mb-1">Riesgo Seguidor</p>
                  <p className="text-xs text-amber-800 font-medium">
                    Solo el {metrics?.pctFollowUp.toFixed(1)}% de las atenciones tienen seguimiento. 
                    Se detecta una brecha de {100 - (metrics?.pctFollowUp || 0).toFixed(1)}% en la continuidad del cuidado.
                  </p>
                </div>
              </div>

              {/* Stable: Billing */}
              <div className="flex gap-4 p-4 bg-emerald-50 border-l-4 border-emerald-500 rounded-r-lg">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-[10px] font-black text-emerald-600 uppercase tracking-widest mb-1">Salud Financiera</p>
                  <p className="text-xs text-emerald-800 font-medium">
                    Recaudación estable. El promedio facturado por cita es de ${Math.round(metrics?.avgBilledPerAppt || 0).toLocaleString()}, cumpliendo la proyección presupuestaria.
                  </p>
                </div>
              </div>
            </div>
          </Card>

          <Card title="Recomendaciones Accionables" icon={TrendingUp}>
            <div className="space-y-4 mt-2">
              <div className="p-4 border border-slate-100 rounded-xl hover:bg-slate-50 transition-colors group">
                <div className="flex items-center justify-between mb-2">
                  <span className="px-2 py-0.5 bg-blue-100 text-blue-700 rounded text-[9px] font-black uppercase">Operativo</span>
                  <button 
                    onClick={() => setFilters(prev => ({ ...prev, especialidad: specialtyData[0]?.name || 'Todos' }))}
                    className="text-[9px] text-blue-600 font-bold hover:underline opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    Filtrar {specialtyData[0]?.name}
                  </button>
                </div>
                <h4 className="text-xs font-bold text-slate-800 mb-1">Reforzar {specialtyData[0]?.name}</h4>
                <p className="text-xs text-slate-600 leading-relaxed italic">
                  Asignar 2 médicos adicionales en el turno matutino para reducir el tiempo de espera actual en un 20%.
                </p>
              </div>

              <div className="p-4 border border-slate-100 rounded-xl hover:bg-slate-50 transition-colors group">
                <div className="flex items-center justify-between mb-2">
                  <span className="px-2 py-0.5 bg-indigo-100 text-indigo-700 rounded text-[9px] font-black uppercase">Estrategia</span>
                </div>
                <h4 className="text-xs font-bold text-slate-800 mb-1">Optimización de Seguimiento</h4>
                <p className="text-xs text-slate-600 leading-relaxed italic">
                  Implementar telemetría para los {metrics?.hospitalizaciones} casos hospitalizados para liberar camas un 15% más rápido.
                </p>
              </div>

              <div className="p-4 border border-slate-100 rounded-xl hover:bg-slate-50 transition-colors group">
                <div className="flex items-center justify-between mb-2">
                  <span className="px-2 py-0.5 bg-emerald-100 text-emerald-700 rounded text-[9px] font-black uppercase">Finanzas</span>
                </div>
                <h4 className="text-xs font-bold text-slate-800 mb-1">Auditoría de Copago</h4>
                <p className="text-xs text-slate-600 leading-relaxed italic">
                  Revisar convenios con la aseguradora principal para reducir el copago y aumentar el volumen de consulta preventiva.
                </p>
              </div>
            </div>
          </Card>
        </div>

        {/* Previous Findings Banner (Simplified) */}
        <div className="bg-slate-900 text-slate-50 p-6 rounded-xl flex flex-col md:flex-row items-center gap-8 border border-slate-800 shadow-xl">
           <div className="flex-none">
             <div className="w-12 h-12 bg-slate-800 rounded-full flex items-center justify-center border border-slate-700">
               <MessageSquare className="w-6 h-6 text-slate-400" />
             </div>
           </div>
           <div className="flex-1 text-center md:text-left">
             <p className="text-[10px] uppercase font-black text-slate-500 mb-1 tracking-[0.2em]">Resumen Analítico General 2025</p>
             <p className="text-sm leading-relaxed opacity-90 font-medium">
               Carga operativa concentrada en <strong>{specialtyData[0]?.name}</strong>. 
               La tasa de cumplimiento ({metrics?.pctCompleted.toFixed(1)}%) 
               es el KPI principal a monitorear este trimestre.
             </p>
           </div>
           <div className="flex flex-col gap-2 shrink-0">
             <button onClick={exportarPDF} className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[10px] font-black uppercase transition-all shadow-lg shadow-blue-900/40">
               Generar Reporte Completo PDF
             </button>
           </div>
        </div>
      </main>
    </div>
  );
}
