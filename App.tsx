import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  LineChart, Crosshair, Download, Plus, Trash2, Eye, EyeOff, 
  ChevronRight, ChevronDown, ChevronLeft, Grid, Layers, 
  RefreshCcw, Type, Activity, MapPin, Beaker, 
  Palette, FileText
} from 'lucide-react';
import { GraphType, AxisRange, GraphFunction, GridSettings, GraphSettings, PredictionPoint } from './types';
import { evaluateFunction, findXFromY, findYFromX, calculatePolynomialRegression, interpolateX, interpolateY, createMonotoneSpline } from './services/mathService';
import GraphView, { GraphViewHandle } from './components/GraphView';

const PRESET_COLORS = ['#6366f1', '#f43f5e', '#10b981', '#f59e0b', '#a855f7', '#06b6d4'];
const DEFAULT_FUNCTIONS: GraphFunction[] = [
  { id: '1', type: 'function', expression: 'x^2', points: '', color: '#6366f1', visible: true, showPoints: false, showTrendline: false, smoothConnect: false, trendlineDegree: 1, showEquation: false }
];
const DEFAULT_X_RANGE: AxisRange = { start: 0.1, end: 10 };
const DEFAULT_Y_RANGE: AxisRange = { start: 0.1, end: 100 };
const DEFAULT_GRAPH_SETTINGS: GraphSettings = {
  title: 'Interactive Analysis',
  xAxisName: 'X Axis',
  yAxisName: 'Y Axis',
  predictedPointColor: '#f59e0b',
  markerSize: 12,
  labelSize: 12,
  labelColor: '#1e293b',
  sieveMarkerColor: '#10b981',
  sieveMarkerSize: 14
};

const CollapsibleSection: React.FC<{
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  isOpen: boolean;
  onToggle: () => void;
  action?: React.ReactNode;
}> = ({ title, icon, children, isOpen, onToggle, action }) => {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between px-1 cursor-pointer select-none group" onClick={onToggle}>
        <div className="flex items-center gap-2.5 text-[#1e293b] font-bold text-base">
          <span className="text-[#6366f1]">{icon}</span>
          <h2>{title}</h2>
          {isOpen ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}
        </div>
        {action && <div onClick={(e) => e.stopPropagation()}>{action}</div>}
      </div>
      {isOpen && <div className="animate-in fade-in slide-in-from-top-1 duration-200">{children}</div>}
    </section>
  );
};

const App: React.FC = () => {
  const [functions, setFunctions] = useState<GraphFunction[]>(DEFAULT_FUNCTIONS);
  const [activeFunctionId, setActiveFunctionId] = useState<string>('1');
  const [graphType, setGraphType] = useState<GraphType>(GraphType.LINEAR);
  const [xRange, setXRange] = useState<AxisRange>(DEFAULT_X_RANGE);
  const [yRange, setYRange] = useState<AxisRange>(DEFAULT_Y_RANGE);
  const [graphSettings, setGraphSettings] = useState<GraphSettings>(DEFAULT_GRAPH_SETTINGS);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [predictionPoints, setPredictionPoints] = useState<PredictionPoint[]>([]);
  const [gridSettings, setGridSettings] = useState<GridSettings>({
    majorColor: '#e2e8f0',
    minorColor: '#f8fafc',
    showMinor: true,
    xInterval: undefined,
    yInterval: undefined
  });

  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    layers: true,
    meta: true,
    grid: true,
    engine: true,
    predictor: true,
    sieve: true,
    savedMarkers: true
  });

  const [predictX, setPredictX] = useState<string>('');
  const [predictY, setPredictY] = useState<string>('');
  const [sieveY, setSieveY] = useState<string>('');
  const [hoverCoords, setHoverCoords] = useState<{ x: number, y: number } | null>(null);

  const graphRef = useRef<GraphViewHandle>(null);

  const isXLog = useMemo(() => graphType === GraphType.LOG_LOG || graphType === GraphType.SEMI_LOG_X, [graphType]);
  const isYLog = useMemo(() => graphType === GraphType.LOG_LOG || graphType === GraphType.SEMI_LOG_Y, [graphType]);

  useEffect(() => {
    if (isXLog) {
      const newStart = xRange.start <= 0 ? 0.001 : xRange.start;
      const newEnd = xRange.end <= 0 ? 100 : xRange.end;
      if (newStart !== xRange.start || newEnd !== xRange.end) {
        setXRange({ start: newStart, end: newEnd });
      }
    }
    if (isYLog) {
      const newStart = yRange.start <= 0 ? 0.001 : yRange.start;
      const newEnd = yRange.end <= 0 ? 100 : yRange.end;
      if (newStart !== yRange.start || newEnd !== yRange.end) {
        setYRange({ start: newStart, end: newEnd });
      }
    }
  }, [graphType]);

  const resetAll = () => {
    setFunctions(DEFAULT_FUNCTIONS);
    setActiveFunctionId('1');
    setXRange(DEFAULT_X_RANGE);
    setYRange(DEFAULT_Y_RANGE);
    setGraphSettings(DEFAULT_GRAPH_SETTINGS);
    setPredictX('');
    setPredictY('');
    setSieveY('');
    setPredictionPoints([]);
    setGraphType(GraphType.LINEAR);
    setGridSettings({
      majorColor: '#e2e8f0',
      minorColor: '#f8fafc',
      showMinor: true,
      xInterval: undefined,
      yInterval: undefined
    });
  };

  const addFunction = () => {
    const id = Math.random().toString(36).substr(2, 9);
    setFunctions([...functions, {
      id, type: 'function', expression: 'x', points: '', color: PRESET_COLORS[functions.length % PRESET_COLORS.length], visible: true, showPoints: true, showTrendline: false, smoothConnect: false, trendlineDegree: 1, showEquation: false
    }]);
    setActiveFunctionId(id);
  };

  const removeFunction = (id: string) => {
    if (functions.length <= 1) return;
    const newFunctions = functions.filter(f => f.id !== id);
    setFunctions(newFunctions);
    if (activeFunctionId === id) setActiveFunctionId(newFunctions[0].id);
  };

  const updateFunction = (id: string, updates: Partial<GraphFunction>) => {
    setFunctions(functions.map(f => f.id === id ? { ...f, ...updates } : f));
  };

  const activeFunction = useMemo(() => functions.find(f => f.id === activeFunctionId) || functions[0], [functions, activeFunctionId]);

  const dataSets = useMemo(() => {
    const sets: Record<string, any> = {};
    const steps = 1200; 

    functions.forEach(f => {
      const xArr: number[] = [];
      const yArr: number[] = [];
      const labels: string[] = [];

      if (f.type === 'function') {
        const xMin = isXLog ? Math.max(xRange.start, 1e-12) : xRange.start;
        const xMax = isXLog ? Math.max(xRange.end, xMin + 1e-12) : xRange.end;
        
        for (let i = 0; i <= steps; i++) {
          let x;
          if (isXLog) {
            x = xMin * Math.pow(xMax / xMin, i / steps);
          } else {
            x = xMin + (i * (xMax - xMin)) / steps;
          }
          const y = evaluateFunction(f.expression, x);
          if (!isNaN(y)) { xArr.push(x); yArr.push(y); }
        }
      } else {
        const rows = f.points.split(';').map(p => p.trim()).filter(Boolean);
        rows.forEach(row => {
          const parts = row.split(',');
          if (parts.length >= 2) {
            const px = parseFloat(parts[0].trim());
            const py = parseFloat(parts[1].trim());
            if (!isNaN(px) && !isNaN(py)) {
              xArr.push(px);
              yArr.push(py);
              const manualLabel = parts[2]?.trim();
              labels.push(manualLabel || `(${px}, ${py})`);
            }
          }
        });
        const zipped = xArr.map((x, i) => ({ x, y: yArr[i], label: labels[i] }));
        zipped.sort((a, b) => a.x - b.x);
        xArr.length = 0; yArr.length = 0; labels.length = 0;
        zipped.forEach(z => { xArr.push(z.x); yArr.push(z.y); labels.push(z.label); });
      }

      let trendline = null;
      let renderCurve = null;
      let equation = "";

      if (f.type === 'points' && f.showTrendline && xArr.length >= (f.trendlineDegree || 1) + 1) {
        const regression = calculatePolynomialRegression(xArr, yArr, f.trendlineDegree || 1, isXLog);
        if (regression) {
          equation = regression.equationString;
          const tx: number[] = [];
          const ty: number[] = [];
          const startX = isXLog ? Math.max(xRange.start, 1e-12) : xRange.start;
          const endX = isXLog ? Math.max(xRange.end, startX + 1e-11) : xRange.end;
          for (let i = 0; i <= steps; i++) {
            let x;
            if (isXLog) {
              x = startX * Math.pow(endX / startX, i / steps);
            } else {
              x = startX + (i / steps) * (endX - startX);
            }
            const y = regression.evaluate(x);
            if (isFinite(y)) { tx.push(x); ty.push(y); }
          }
          trendline = { x: tx, y: ty };
        }
      }

      if (f.type === 'points' && f.smoothConnect && xArr.length >= 2) {
        const spline = createMonotoneSpline(xArr, yArr, isXLog, isYLog);
        if (spline) {
          const sx: number[] = [];
          const sy: number[] = [];
          
          let startX = xArr[0];
          let endX = xArr[xArr.length - 1];
          
          if (isXLog) {
            const firstPositive = xArr.find(v => v > 0);
            const lastPositive = [...xArr].reverse().find(v => v > 0);
            if (firstPositive !== undefined && lastPositive !== undefined) {
              startX = firstPositive;
              endX = lastPositive;
            } else {
              startX = 1e-12; // Fallback
            }
          }

          const splineSteps = 1000;
          for (let i = 0; i <= splineSteps; i++) {
            let x;
            if (isXLog) {
              x = startX * Math.pow(endX / startX, i / splineSteps);
            } else {
              x = startX + (i / splineSteps) * (endX - startX);
            }
            const y = spline(x);
            if (isFinite(y)) { sx.push(x); sy.push(y); }
          }
          renderCurve = { x: sx, y: sy };
        }
      }

      sets[f.id] = { x: xArr, y: yArr, labels, trendline, renderCurve, equation };
    });
    return sets;
  }, [functions, xRange, graphType, isXLog, isYLog]);

  const currentPredictedPoint = useMemo(() => {
    const xInput = parseFloat(predictX);
    const yInput = parseFloat(predictY);
    
    if (activeFunction.type === 'function') {
      const searchRange: [number, number] = [xRange.start, xRange.end];
      if (!isNaN(xInput)) {
        return { x: xInput, y: findYFromX(activeFunction.expression, xInput) };
      }
      if (!isNaN(yInput)) {
        const x = findXFromY(activeFunction.expression, yInput, searchRange, isXLog, isYLog);
        if (x !== null) return { x, y: yInput };
      }
    } else if (activeFunction.type === 'points') {
      const data = dataSets[activeFunction.id];
      if (data) {
        const lookupX = data.trendline?.x || data.renderCurve?.x || data.x;
        const lookupY = data.trendline?.y || data.renderCurve?.y || data.y;

        if (!isNaN(xInput)) {
          const y = interpolateY(xInput, lookupX, lookupY, isXLog, isYLog);
          if (y !== null) return { x: xInput, y };
        }
        if (!isNaN(yInput)) {
          const x = interpolateX(yInput, lookupX, lookupY, isXLog, isYLog);
          if (x !== null) return { x, y: yInput };
        }
      }
    }
    return null;
  }, [predictX, predictY, activeFunction, xRange, isXLog, isYLog, dataSets]);

  const sieveResult = useMemo(() => {
    const targetY = parseFloat(sieveY);
    if (isNaN(targetY)) return null;

    if (activeFunction.type === 'function') {
      const searchRange: [number, number] = [xRange.start, xRange.end];
      const x = findXFromY(activeFunction.expression, targetY, searchRange, isXLog, isYLog);
      return x !== null ? { x, y: targetY, isSieve: true } : null;
    } else if (activeFunction.type === 'points') {
      const data = dataSets[activeFunction.id];
      if (data) {
        const lookupX = data.trendline?.x || data.renderCurve?.x || data.x;
        const lookupY = data.trendline?.y || data.renderCurve?.y || data.y;
        
        const x = interpolateX(targetY, lookupX, lookupY, isXLog, isYLog);
        if (x !== null) return { x, y: targetY, isSieve: true };
      }
    }
    return null;
  }, [sieveY, activeFunction, xRange, dataSets, isXLog, isYLog]);

  const addPredictionMarker = () => {
    if (currentPredictedPoint) {
      const id = Math.random().toString(36).substr(2, 9);
      setPredictionPoints([
        ...predictionPoints, 
        { 
          ...currentPredictedPoint, 
          id, 
          label: `P: (${currentPredictedPoint.x}, ${currentPredictedPoint.y})`,
          color: graphSettings.predictedPointColor,
          size: graphSettings.markerSize
        }
      ]);
    }
  };

  const addSieveMarker = () => {
    if (sieveResult) {
      const id = Math.random().toString(36).substr(2, 9);
      setPredictionPoints([
        ...predictionPoints, 
        { 
          ...sieveResult, 
          id, 
          label: `D${sieveResult.y}: ${sieveResult.x}`,
          color: graphSettings.sieveMarkerColor,
          size: graphSettings.sieveMarkerSize
        }
      ]);
    }
  };

  const removePredictionPoint = (id: string) => {
    setPredictionPoints(predictionPoints.filter(p => p.id !== id));
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#f8fafc] text-slate-900 overflow-hidden font-sans">
      <style>{`
        input::-webkit-outer-spin-button,
        input::-webkit-inner-spin-button {
          -webkit-appearance: none;
          margin: 0;
        }
        input[type=number] {
          -moz-appearance: textfield;
        }
        
        input[type='range']::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          width: 20px;
          height: 20px;
          background: #6366f1;
          cursor: pointer;
          border-radius: 50%;
          border: 3px solid white;
          box-shadow: 0 2px 4px rgba(0,0,0,0.1);
        }
        input[type='range']::-moz-range-thumb {
          width: 20px;
          height: 20px;
          background: #6366f1;
          cursor: pointer;
          border-radius: 50%;
          border: 3px solid white;
          box-shadow: 0 2px 4px rgba(0,0,0,0.1);
        }
        .custom-color-swatch {
          width: 32px;
          height: 20px;
          border-radius: 4px;
          border: 1px solid #e2e8f0;
          cursor: pointer;
          appearance: none;
          padding: 0;
        }
        .custom-color-swatch::-webkit-color-swatch-wrapper {
          padding: 0;
        }
        .custom-color-swatch::-webkit-color-swatch {
          border: none;
          border-radius: 4px;
        }
        .marker-card {
           background: #ffffff;
           box-shadow: 0 4px 12px rgba(0,0,0,0.03);
           border-radius: 20px;
           padding: 12px 16px;
           display: flex;
           align-items: center;
           justify-content: space-between;
           border: 1px solid #f1f5f9;
           transition: all 0.2s ease;
        }
        .marker-card:hover {
           box-shadow: 0 6px 16px rgba(0,0,0,0.05);
           transform: translateY(-1px);
        }
      `}</style>
      <aside className={`fixed md:relative z-30 h-screen transition-all duration-500 ease-in-out bg-white border-r border-slate-100 shadow-2xl overflow-hidden ${isSidebarOpen ? 'w-[320px] lg:w-[380px]' : 'w-0'}`}>
        <div className="w-[320px] lg:w-[380px] h-full overflow-y-auto p-6 space-y-7 scrollbar-hide pb-20">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-[#6366f1] rounded-2xl shadow-lg shadow-indigo-100"><LineChart className="w-5 h-5 text-white" /></div>
              <div>
                <h1 className="text-xl font-bold text-slate-800 tracking-tight">GraphingPro</h1>
                <p className="text-[9px] uppercase font-black text-indigo-500 tracking-widest">connect your dreams</p>
              </div>
            </div>
            <button onClick={resetAll} className="p-2.5 bg-slate-50 hover:bg-slate-100 rounded-2xl text-slate-500 hover:text-indigo-600 transition-all border border-slate-200" title="Reset All Settings">
              <RefreshCcw className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-6">
            <CollapsibleSection title="Graph Engine" icon={<Activity className="w-5 h-5" />} isOpen={openSections.engine} onToggle={() => setOpenSections(p => ({...p, engine: !p.engine}))}>
              <div className="space-y-4 bg-white p-5 rounded-[2rem] border border-[#f1f5f9] shadow-sm">
                <div className="flex bg-[#f8fafc] p-1 rounded-xl shadow-inner ring-1 ring-slate-100">
                  {(['LINEAR', 'LOG_LOG', 'SEMI_LOG_X', 'SEMI_LOG_Y'] as const).map(type => (
                    <button key={type} onClick={() => setGraphType(GraphType[type])} className={`flex-1 py-1.5 text-[8px] font-black rounded-lg transition-all ${graphType === GraphType[type] ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-400 hover:text-slate-600'}`}>
                      {type.replace('_', ' ').replace('SEMI LOG', 'S.LOG')}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider">X Start/End</label>
                    <div className="flex items-center gap-1">
                      <input type="number" step="any" value={xRange.start} onChange={e => setXRange({...xRange, start: parseFloat(e.target.value) || 0})} className="w-full px-2 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono focus:ring-2 focus:ring-indigo-100 outline-none text-center" />
                      <input type="number" step="any" value={xRange.end} onChange={e => setXRange({...xRange, end: parseFloat(e.target.value) || 1})} className="w-full px-2 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono focus:ring-2 focus:ring-indigo-100 outline-none text-center" />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Y Start/End</label>
                    <div className="flex items-center gap-1">
                      <input type="number" step="any" value={yRange.start} onChange={e => setYRange({...yRange, start: parseFloat(e.target.value) || 0})} className="w-full px-2 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono focus:ring-2 focus:ring-indigo-100 outline-none text-center" />
                      <input type="number" step="any" value={yRange.end} onChange={e => setYRange({...yRange, end: parseFloat(e.target.value) || 1})} className="w-full px-2 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono focus:ring-2 focus:ring-indigo-100 outline-none text-center" />
                    </div>
                  </div>
                </div>
              </div>
            </CollapsibleSection>

            <CollapsibleSection title="Predictor" icon={<Crosshair className="w-5 h-5" />} isOpen={openSections.predictor} onToggle={() => setOpenSections(p => ({...p, predictor: !p.predictor}))}>
              <div className="bg-[#6366f1] p-6 rounded-[2rem] text-white space-y-4 shadow-xl shadow-indigo-100">
                <div className="space-y-3">
                  <div className="flex items-center gap-2 bg-white/10 rounded-2xl p-2.5 backdrop-blur-sm border border-white/10">
                    <span className="text-[10px] font-black w-4 text-indigo-200">X</span>
                    <input type="number" step="any" value={predictX} onChange={e => { setPredictX(e.target.value); setPredictY(''); setSieveY(''); }} className="flex-1 bg-transparent text-xs font-bold focus:outline-none placeholder:text-white/40" placeholder="Input X" />
                    <span className="text-xs font-black bg-white text-indigo-600 px-3 py-1.5 rounded-xl min-w-[60px] text-center shadow-lg">{currentPredictedPoint ? currentPredictedPoint.y : '--'}</span>
                  </div>
                  <div className="flex items-center gap-2 bg-white/10 rounded-2xl p-2.5 backdrop-blur-sm border border-white/10">
                    <span className="text-[10px] font-black w-4 text-indigo-200">Y</span>
                    <input type="number" step="any" value={predictY} onChange={e => { setPredictY(e.target.value); setPredictX(''); setSieveY(''); }} className="flex-1 bg-transparent text-xs font-bold focus:outline-none placeholder:text-white/40" placeholder="Input Y" />
                    <span className="text-xs font-black bg-white text-indigo-600 px-3 py-1.5 rounded-xl min-w-[60px] text-center shadow-lg">{currentPredictedPoint ? currentPredictedPoint.x : '--'}</span>
                  </div>
                </div>
                <div className="space-y-3 pt-2 border-t border-white/10">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black text-indigo-100 uppercase tracking-wider">Color</span>
                    <input type="color" value={graphSettings.predictedPointColor} onChange={e => setGraphSettings({...graphSettings, predictedPointColor: e.target.value})} className="custom-color-swatch w-10 h-8" />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-black text-indigo-100 uppercase tracking-wider">
                      <span>Size</span>
                      <span>{graphSettings.markerSize}px</span>
                    </div>
                    <input type="range" min="4" max="32" step="1" value={graphSettings.markerSize} onChange={e => setGraphSettings({...graphSettings, markerSize: parseInt(e.target.value)})} className="w-full h-1 bg-indigo-400 rounded-lg appearance-none cursor-pointer accent-white" />
                  </div>
                </div>
                <button onClick={addPredictionMarker} disabled={!currentPredictedPoint} className="w-full py-2.5 bg-white/10 hover:bg-white/20 border border-white/20 rounded-xl text-[10px] font-black uppercase tracking-widest transition-colors flex items-center justify-center gap-2 disabled:opacity-50">
                  <MapPin className="w-3.5 h-3.5" /> Insert Point
                </button>
              </div>
            </CollapsibleSection>

            <CollapsibleSection title="Sieve Analysis" icon={<Beaker className="w-5 h-5" />} isOpen={openSections.sieve} onToggle={() => setOpenSections(p => ({...p, sieve: !p.sieve}))}>
              <div className="bg-[#10b981] p-6 rounded-[2rem] text-white space-y-4 shadow-xl shadow-emerald-100">
                <div className="space-y-1">
                  <label className="text-[9px] font-black text-emerald-100 uppercase">Target % Passing (D-Value)</label>
                  <div className="flex items-center gap-2 bg-white/10 rounded-2xl p-2.5 backdrop-blur-sm border border-white/10">
                    <span className="text-[10px] font-black w-4 text-emerald-200">Y</span>
                    <input type="number" step="any" value={sieveY} onChange={e => { setSieveY(e.target.value); setPredictX(''); setPredictY(''); }} className="flex-1 bg-transparent text-xs font-bold focus:outline-none placeholder:text-white/40" placeholder="e.g. 10, 30, 60" />
                    <div className="flex flex-col items-center">
                      <span className="text-[7px] font-black uppercase text-emerald-200">Diameter (X)</span>
                      <span className="text-xs font-black bg-white text-emerald-600 px-3 py-1.5 rounded-xl min-w-[60px] text-center shadow-lg">{sieveResult ? sieveResult.x : '--'}</span>
                    </div>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => { setSieveY('10'); setPredictX(''); setPredictY(''); }} className="flex-1 py-1.5 bg-white/10 hover:bg-white/20 rounded-lg text-[8px] font-black uppercase transition-all">D10</button>
                  <button onClick={() => { setSieveY('30'); setPredictX(''); setPredictY(''); }} className="flex-1 py-1.5 bg-white/10 hover:bg-white/20 rounded-lg text-[8px] font-black uppercase transition-all">D30</button>
                  <button onClick={() => { setSieveY('60'); setPredictX(''); setPredictY(''); }} className="flex-1 py-1.5 bg-white/10 hover:bg-white/20 rounded-lg text-[8px] font-black uppercase transition-all">D60</button>
                </div>
                <div className="space-y-3 pt-2 border-t border-white/10">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black text-emerald-100 uppercase tracking-wider">Color</span>
                    <input type="color" value={graphSettings.sieveMarkerColor} onChange={e => setGraphSettings({...graphSettings, sieveMarkerColor: e.target.value})} className="custom-color-swatch w-10 h-8" />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-black text-emerald-100 uppercase tracking-wider">
                      <span>Size</span>
                      <span>{graphSettings.sieveMarkerSize}px</span>
                    </div>
                    <input type="range" min="4" max="32" step="1" value={graphSettings.sieveMarkerSize} onChange={e => setGraphSettings({...graphSettings, sieveMarkerSize: parseInt(e.target.value)})} className="w-full h-1 bg-emerald-400 rounded-lg appearance-none cursor-pointer accent-white" />
                  </div>
                </div>
                <button onClick={addSieveMarker} disabled={!sieveResult} className="w-full py-2.5 bg-white/10 hover:bg-white/20 border border-white/20 rounded-xl text-[10px] font-black uppercase tracking-widest transition-colors flex items-center justify-center gap-2 disabled:opacity-50">
                  <MapPin className="w-3.5 h-3.5" /> Insert D-Point
                </button>
              </div>
            </CollapsibleSection>

            {predictionPoints.length > 0 && (
              <div className="bg-white p-6 rounded-[2.5rem] border border-slate-100 shadow-sm space-y-5">
                <div className="flex items-center gap-2.5 text-[#94a3b8] font-bold text-[13px] uppercase tracking-widest px-1">
                   <MapPin className="w-4 h-4" />
                   <h3>Saved Markers</h3>
                </div>
                <div className="space-y-3">
                   {predictionPoints.map(p => (
                     <div key={p.id} className="marker-card group animate-in slide-in-from-bottom-2">
                        <div className="flex items-center gap-4">
                           <div className="w-9 h-4.5 rounded-md shadow-sm shrink-0" style={{ backgroundColor: p.color }} />
                           <span className="text-[13px] font-mono font-bold text-slate-800 tracking-tight">{p.label}</span>
                        </div>
                        <button onClick={() => removePredictionPoint(p.id)} className="p-2 bg-transparent hover:bg-red-50 text-[#ef4444] rounded-xl transition-all opacity-40 group-hover:opacity-100">
                           <Trash2 className="w-4 h-4" />
                        </button>
                     </div>
                   ))}
                </div>
              </div>
            )}

            <CollapsibleSection title="Labels & Axis" icon={<Type className="w-5 h-5" />} isOpen={openSections.meta} onToggle={() => setOpenSections(p => ({...p, meta: !p.meta}))}>
              <div className="space-y-6 bg-white p-6 rounded-[2rem] border border-[#f1f5f9] shadow-sm">
                <div className="space-y-2">
                   <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Graph Title</label>
                   <input type="text" placeholder="Interactive Analysis" value={graphSettings.title} onChange={e => setGraphSettings({...graphSettings, title: e.target.value})} className="w-full px-4 py-3 bg-white border border-slate-100 rounded-2xl text-sm font-semibold focus:ring-2 focus:ring-indigo-100 outline-none shadow-sm" />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider">X Axis Name</label>
                    <input type="text" value={graphSettings.xAxisName} onChange={e => setGraphSettings({...graphSettings, xAxisName: e.target.value})} className="w-full px-4 py-3 bg-white border border-slate-100 rounded-2xl text-sm font-semibold outline-none shadow-sm" />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Y Axis Name</label>
                    <input type="text" value={graphSettings.yAxisName} onChange={e => setGraphSettings({...graphSettings, yAxisName: e.target.value})} className="w-full px-4 py-3 bg-white border border-slate-100 rounded-2xl text-sm font-semibold outline-none shadow-sm" />
                  </div>
                </div>
                <div className="space-y-3 pt-2 border-t border-slate-50">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Type className="w-4 h-4 text-slate-400" />
                      <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Label Text Size</span>
                    </div>
                    <span className="text-[11px] font-bold text-slate-400">{graphSettings.labelSize}px</span>
                  </div>
                  <input type="range" min="6" max="32" step="1" value={graphSettings.labelSize} onChange={e => setGraphSettings({...graphSettings, labelSize: parseInt(e.target.value)})} className="w-full h-1 bg-indigo-50 rounded-lg appearance-none cursor-pointer accent-[#6366f1]" />
                  <div className="flex items-center justify-between mt-4">
                    <div className="flex items-center gap-2">
                      <Palette className="w-4 h-4 text-slate-400" />
                      <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Label Color</span>
                    </div>
                    <input type="color" value={graphSettings.labelColor} onChange={e => setGraphSettings({...graphSettings, labelColor: e.target.value})} className="custom-color-swatch w-10 h-8" />
                  </div>
                </div>
              </div>
            </CollapsibleSection>

            <CollapsibleSection title="Grid & Intervals" icon={<Grid className="w-5 h-5" />} isOpen={openSections.grid} onToggle={() => setOpenSections(p => ({...p, grid: !p.grid}))}>
               <div className="bg-white p-6 rounded-[2rem] border border-[#f1f5f9] shadow-sm space-y-6">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider">X Interval</label>
                      <input type="number" step="any" placeholder="Auto" value={gridSettings.xInterval || ''} onChange={e => setGridSettings({...gridSettings, xInterval: parseFloat(e.target.value) || undefined})} className="w-full px-4 py-3 bg-white border border-slate-100 rounded-2xl text-sm font-semibold placeholder:text-slate-300 outline-none shadow-sm" />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Y Interval</label>
                      <input type="number" step="any" placeholder="Auto" value={gridSettings.yInterval || ''} onChange={e => setGridSettings({...gridSettings, yInterval: parseFloat(e.target.value) || undefined})} className="w-full px-4 py-3 bg-white border border-slate-100 rounded-2xl text-sm font-semibold placeholder:text-slate-300 outline-none shadow-sm" />
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-2">
                    <span className="text-[11px] font-black text-[#64748b] uppercase tracking-wider">Major Grid</span>
                    <input type="color" value={gridSettings.majorColor} onChange={e => setGridSettings({...gridSettings, majorColor: e.target.value})} className="custom-color-swatch w-10 h-10" />
                  </div>
                  <div className="flex items-center justify-between border-t border-slate-50 pt-4">
                    <span className="text-[11px] font-black text-[#64748b] uppercase tracking-wider">Minor Grid</span>
                    <div className="flex items-center gap-3">
                      <button onClick={() => setGridSettings({...gridSettings, showMinor: !gridSettings.showMinor})} className={`p-2 rounded-xl transition-all ${gridSettings.showMinor ? 'bg-[#6366f1] text-white' : 'bg-slate-100 text-slate-400'}`}>
                        <Eye className="w-4 h-4" />
                      </button>
                      <input type="color" value={gridSettings.minorColor} onChange={e => setGridSettings({...gridSettings, minorColor: e.target.value})} className="custom-color-swatch w-10 h-10" />
                    </div>
                  </div>
               </div>
            </CollapsibleSection>

            <CollapsibleSection title="Layers" icon={<Layers className="w-5 h-5" />} isOpen={openSections.layers} onToggle={() => setOpenSections(p => ({...p, layers: !p.layers}))} action={<button onClick={addFunction} className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg hover:bg-indigo-100 transition-colors"><Plus className="w-4 h-4" /></button>}>
              <div className="space-y-3">
                {functions.map(f => (
                  <div key={f.id} onClick={() => setActiveFunctionId(f.id)} className={`p-4 rounded-[1.5rem] border-2 transition-all cursor-pointer ${activeFunctionId === f.id ? 'border-indigo-500 bg-white shadow-md' : 'border-slate-50 bg-slate-50/50 hover:bg-slate-50'}`}>
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <input type="color" value={f.color} onChange={e => updateFunction(f.id, { color: e.target.value })} onClick={e => e.stopPropagation()} className="w-6 h-6 p-0 border-0 bg-transparent cursor-pointer rounded-lg" />
                        <div className="flex bg-slate-100 rounded-xl p-0.5">
                          <button onClick={e => { e.stopPropagation(); updateFunction(f.id, { type: 'function' }); }} className={`px-2 py-0.5 text-[9px] font-black rounded-lg transition-all ${f.type === 'function' ? 'bg-white shadow-sm text-indigo-600' : 'text-slate-400'}`}>EQ</button>
                          <button onClick={e => { e.stopPropagation(); updateFunction(f.id, { type: 'points' }); }} className={`px-2 py-0.5 text-[9px] font-black rounded-lg transition-all ${f.type === 'points' ? 'bg-white shadow-sm text-indigo-600' : 'text-slate-400'}`}>PTS</button>
                        </div>
                      </div>
                      <div className="flex gap-1">
                        <button onClick={e => { e.stopPropagation(); updateFunction(f.id, { visible: !f.visible }); }} className={`p-1 ${f.visible ? 'text-indigo-500' : 'text-slate-300'}`}>{f.visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}</button>
                        <button onClick={e => { e.stopPropagation(); removeFunction(f.id); }} className="p-1 text-red-400"><Trash2 className="w-4 h-4" /></button>
                      </div>
                    </div>
                    {f.type === 'function' ? (
                      <input type="text" value={f.expression} onChange={e => updateFunction(f.id, { expression: e.target.value })} className="w-full bg-slate-100 px-3 py-2 rounded-xl text-xs font-mono font-bold outline-none" />
                    ) : (
                      <div className="space-y-2">
                        <textarea value={f.points} placeholder="x,y,label; ..." onChange={e => updateFunction(f.id, { points: e.target.value })} className="w-full bg-slate-100 px-3 py-2 rounded-xl text-[10px] font-mono min-h-[70px] outline-none" />
                        <div className="grid grid-cols-2 gap-1 px-1">
                          <label className="flex items-center gap-2 cursor-pointer group">
                            <input type="checkbox" checked={f.showPoints} onChange={e => updateFunction(f.id, { showPoints: e.target.checked })} className="w-3.5 h-3.5 rounded border-slate-300 text-indigo-600" />
                            <span className="text-[8px] font-black text-slate-500 uppercase tracking-tighter">Markers</span>
                          </label>
                          <label className="flex items-center gap-2 cursor-pointer group">
                            <input type="checkbox" checked={f.smoothConnect} onChange={e => updateFunction(f.id, { smoothConnect: e.target.checked })} className="w-3.5 h-3.5 rounded border-slate-300 text-emerald-600" />
                            <span className="text-[8px] font-black text-slate-500 uppercase tracking-tighter">Smooth</span>
                          </label>
                          <label className="flex items-center gap-2 cursor-pointer group mt-1">
                            <input type="checkbox" checked={f.showTrendline} onChange={e => updateFunction(f.id, { showTrendline: e.target.checked })} className="w-3.5 h-3.5 rounded border-slate-300 text-indigo-600" />
                            <span className="text-[8px] font-black text-slate-500 uppercase tracking-tighter">Best Fit</span>
                          </label>
                          <div className="flex items-center gap-1 mt-1">
                            <span className="text-[7px] font-black text-slate-400 uppercase">Deg:</span>
                            <input type="number" value={f.trendlineDegree || 1} onChange={e => updateFunction(f.id, { trendlineDegree: parseInt(e.target.value) || 1 })} className="w-10 px-1 py-0.5 bg-slate-100 border border-slate-200 rounded text-[9px] font-bold outline-none" />
                          </div>
                          <label className="flex items-center gap-2 cursor-pointer group mt-1 col-span-2">
                            <input type="checkbox" checked={f.showEquation} onChange={e => updateFunction(f.id, { showEquation: e.target.checked })} className="w-3.5 h-3.5 rounded border-slate-300 text-indigo-600" />
                            <span className="text-[8px] font-black text-slate-500 uppercase tracking-tighter flex items-center gap-1"><FileText className="w-3 h-3"/> Show Equation</span>
                          </label>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </CollapsibleSection>
          </div>
        </div>
      </aside>

      <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className={`fixed top-1/2 -translate-y-1/2 z-40 h-20 w-8 bg-indigo-600 text-white flex items-center justify-center rounded-r-2xl shadow-2xl hover:bg-indigo-700 transition-all duration-500 border-l border-white/20 ${isSidebarOpen ? 'left-[320px] lg:left-[380px]' : 'left-0'}`}>
        {isSidebarOpen ? <ChevronLeft className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
      </button>

      <main className="flex-1 flex flex-col h-screen overflow-hidden bg-white transition-all duration-500">
        <header className="h-14 border-b border-slate-100 flex items-center justify-between px-4 md:px-8 shrink-0 bg-white/80 backdrop-blur-md z-10 shadow-sm">
          <div className="flex items-center gap-6 md:gap-8">
            <div className="flex flex-col">
              <span className="text-[8px] uppercase font-black text-slate-400 tracking-widest">Core Status</span>
              <div className="flex items-center gap-2">
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]"></div>
                <span className="text-[9px] font-black text-slate-700 uppercase tracking-widest">Active</span>
              </div>
            </div>
            {hoverCoords && (
              <div className="bg-slate-900 text-white px-3 py-1.5 rounded-lg flex gap-3 shadow-lg animate-in slide-in-from-top-1">
                <div className="flex flex-col"><span className="text-[7px] text-slate-500 font-black uppercase tracking-widest">X</span><span className="text-[10px] font-mono font-black text-emerald-400">{hoverCoords.x}</span></div>
                <div className="w-px h-4 bg-white/10 my-auto"></div>
                <div className="flex flex-col"><span className="text-[7px] text-slate-500 font-black uppercase tracking-widest">Y</span><span className="text-[10px] font-mono font-black text-emerald-400">{hoverCoords.y}</span></div>
              </div>
            )}
          </div>
          <button onClick={() => graphRef.current?.exportImage()} className="flex items-center gap-2 px-3 py-1.5 bg-slate-900 text-white rounded-lg text-[8px] font-black uppercase tracking-widest shadow hover:bg-slate-800 transition-all active:scale-95 group">
            <Download className="w-3 h-3" /> <span>Export</span>
          </button>
        </header>

        <div className="flex-1 p-2 flex flex-col bg-slate-50/20 overflow-hidden">
          <div className="flex-1 relative overflow-hidden rounded-[1rem] border border-slate-200 shadow-xl bg-white ring-2 ring-slate-100/10 min-h-[300px]">
            <GraphView 
              ref={graphRef} functions={functions} dataSets={dataSets} xRange={xRange} yRange={yRange} 
              graphType={graphType} gridSettings={gridSettings} graphSettings={graphSettings}
              predictionPoints={predictionPoints} 
              currentPrediction={sieveResult || currentPredictedPoint}
              onHover={(x, y) => setHoverCoords({ x, y })}
            />
          </div>

          <footer className="mt-2 shrink-0 flex items-center justify-end gap-6 pb-2 pr-4 select-none pointer-events-none">
            <p className="text-[8px] font-black uppercase text-slate-400 tracking-widest">Core v4.7</p>
            <div className="flex items-center gap-4">
               <p className="text-[10px] font-semibold text-slate-600 tracking-tight">Developed by: <span className="text-indigo-900 font-black">Sabbir Ahamed Siam</span></p>
               <span className="text-[9px] font-black uppercase text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-full border border-indigo-100">Civil Engineering, CUET</span>
            </div>
          </footer>
        </div>
      </main>

      {isSidebarOpen && (
        <div className="fixed inset-0 bg-slate-900/10 backdrop-blur-[1px] z-20 md:hidden" onClick={() => setIsSidebarOpen(false)} />
      )}
    </div>
  );
};

export default App;