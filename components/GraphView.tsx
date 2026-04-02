import React, { useEffect, useRef, useImperativeHandle, forwardRef } from 'react';
import { GraphType, AxisRange, GraphFunction, GridSettings, GraphSettings, PredictionPoint } from '../types';

interface GraphViewProps {
  functions: GraphFunction[];
  dataSets: Record<string, { 
    x: number[], 
    y: number[], 
    labels?: string[], 
    trendline?: { x: number[], y: number[] }, 
    renderCurve?: { x: number[], y: number[] },
    equation?: string 
  }>;
  xRange: AxisRange;
  yRange: AxisRange;
  graphType: GraphType;
  gridSettings: GridSettings;
  graphSettings: GraphSettings;
  predictionPoints: PredictionPoint[];
  currentPrediction: { x: number, y: number, isSieve?: boolean } | null;
  onHover?: (x: number, y: number) => void;
}

export interface GraphViewHandle {
  exportImage: () => void;
}

declare const Plotly: any;

const GraphView = forwardRef<GraphViewHandle, GraphViewProps>(({ 
  functions,
  dataSets,
  xRange, 
  yRange, 
  graphType, 
  gridSettings,
  graphSettings,
  predictionPoints,
  currentPrediction,
  onHover,
}, ref) => {
  const plotRef = useRef<HTMLDivElement>(null);

  useImperativeHandle(ref, () => ({
    exportImage: () => {
      if (!plotRef.current) return;
      
      const exportWidth = 1200; 
      const exportHeight = 900;
      const exportScale = 4;

      Plotly.downloadImage(plotRef.current, {
        format: 'png',
        width: exportWidth,
        height: exportHeight,
        scale: exportScale,
        filename: (graphSettings.title || 'grain_size_analysis').toLowerCase().replace(/\s+/g, '_')
      });
    }
  }));

  useEffect(() => {
    const currentPlotRef = plotRef.current;
    if (!currentPlotRef || typeof Plotly === 'undefined') return;

    const traces: any[] = [];
    const annotations: any[] = [];
    const shapes: any[] = [];

    const pointTextStyle = { 
      family: 'Inter, sans-serif', 
      size: graphSettings.labelSize, 
      color: graphSettings.labelColor,
      weight: 'bold'
    };

    functions.filter(f => f.visible && dataSets[f.id]).forEach((f, idx) => {
      const data = dataSets[f.id];
      
      // Plot the curve line ONLY if it's a function or smoothConnect is enabled
      if (f.type === 'function' || f.smoothConnect) {
        let plotX = data.x;
        let plotY = data.y;

        if (f.type === 'points' && f.smoothConnect && data.renderCurve) {
          plotX = data.renderCurve.x;
          plotY = data.renderCurve.y;
        }

        traces.push({
          x: plotX,
          y: plotY,
          name: f.type === 'function' ? `f(x)` : 'Gradation Curve',
          mode: 'lines',
          line: { 
            color: f.color, 
            width: 5,
            shape: 'linear'
          }, 
          type: 'scatter',
          showlegend: false,
          hoverinfo: 'none',
        });
      }

      // Plot markers for points
      if (f.type === 'points') {
        traces.push({
          x: data.x,
          y: data.y,
          text: (f.showPoints) ? data.x.map((x, i) => `(${x}, ${data.y[i]})`) : [],
          mode: 'markers+text',
          textposition: 'top center',
          marker: { 
            size: 10, 
            color: 'black', 
            line: { color: 'white', width: 2 } 
          },
          textfont: pointTextStyle, 
          type: 'scatter',
          showlegend: false,
          hoverinfo: 'x+y+text',
        });
      }

      // Best Fit Trendline
      if (f.showTrendline && data.trendline) {
        traces.push({
          x: data.trendline.x,
          y: data.trendline.y,
          mode: 'lines',
          line: { color: f.color, width: 3.5, dash: 'dot', shape: 'linear' },
          type: 'scatter',
          showlegend: false,
          hoverinfo: 'none',
        });

        if (f.showEquation && data.equation) {
          annotations.push({
            x: 0.05,
            y: 0.95 - (idx * 0.05),
            xref: 'paper',
            yref: 'paper',
            text: `<b>${data.equation}</b>`,
            showarrow: false,
            font: { family: 'JetBrains Mono, monospace', size: 10, color: f.color },
            bgcolor: 'rgba(255, 255, 255, 0.8)',
            bordercolor: f.color,
            borderwidth: 1,
            borderpad: 4,
            align: 'left'
          });
        }
      }
    });

    const allMarkers = [...predictionPoints];
    if (currentPrediction) {
        allMarkers.push({
            id: 'temp-current',
            ...currentPrediction,
            label: currentPrediction.isSieve ? `D${currentPrediction.y} = ${currentPrediction.x}` : `(${currentPrediction.x}, ${currentPrediction.y})`,
            color: currentPrediction.isSieve ? graphSettings.sieveMarkerColor : graphSettings.predictedPointColor,
            size: currentPrediction.isSieve ? graphSettings.sieveMarkerSize : graphSettings.markerSize
        });
    }

    allMarkers.forEach(p => {
      const isSieve = p.label?.startsWith('D');
      const markerColor = p.color || (isSieve ? graphSettings.sieveMarkerColor : graphSettings.predictedPointColor);
      
      if (isSieve) {
        shapes.push({
          type: 'line',
          xref: 'x',
          yref: 'y',
          x0: p.x,
          y0: yRange.start, 
          x1: p.x,
          y1: p.y,
          line: { color: markerColor, width: 2.5, dash: 'dash' }
        });
      }

      traces.push({
        x: [p.x],
        y: [p.y],
        text: [`<b>${p.label}</b>`],
        mode: 'markers+text',
        showlegend: false,
        textposition: isSieve ? 'top right' : 'top center',
        marker: {
          size: (p.size || (isSieve ? graphSettings.sieveMarkerSize : graphSettings.markerSize)) + 4,
          color: markerColor,
          symbol: 'circle', 
          line: { color: 'white', width: 2.5 }
        },
        textfont: {
          family: 'Inter, sans-serif',
          size: graphSettings.labelSize + 1, 
          color: markerColor,
          weight: 'bold'
        },
        type: 'scatter',
        hoverinfo: 'text'
      });
    });

    const isXLog = (graphType === GraphType.LOG_LOG || graphType === GraphType.SEMI_LOG_X);
    const isYLog = (graphType === GraphType.LOG_LOG || graphType === GraphType.SEMI_LOG_Y);

    const layout = {
      title: {
        text: `<b>${graphSettings.title}</b>`,
        font: { family: 'Inter, sans-serif', size: 22, color: '#0f172a' }
      },
      font: { family: 'Inter, sans-serif', size: 12, color: '#334155' },
      autosize: true,
      margin: { l: 60, r: 40, t: 80, b: 60 },
      hovermode: 'closest',
      showlegend: false,
      xaxis: {
        title: { text: `<b>${graphSettings.xAxisName}</b>`, font: { color: '#0f172a', size: 14 } },
        gridcolor: gridSettings.majorColor,
        gridwidth: 1,
        zeroline: true,
        zerolinecolor: '#cbd5e1',
        zerolinewidth: 2,
        showgrid: true,
        type: isXLog ? 'log' : 'linear',
        tickmode: isXLog ? 'auto' : (gridSettings.xInterval ? 'linear' : 'auto'),
        dtick: isXLog ? undefined : gridSettings.xInterval,
        range: isXLog 
            ? [Math.log10(Math.max(xRange.start, 1e-12)), Math.log10(Math.max(xRange.end, 1e-12))] 
            : [xRange.start, xRange.end],
        minor: { 
            showgrid: gridSettings.showMinor, 
            gridcolor: gridSettings.minorColor, 
            gridwidth: 0.5,
            nticks: isXLog ? 9 : undefined 
        },
        tickfont: { family: 'JetBrains Mono, monospace', size: 11, color: '#0f172a', weight: 'bold' },
        mirror: true,
        linecolor: '#0f172a',
        linewidth: 1.5,
        exponentformat: 'power'
      },
      yaxis: {
        title: { text: `<b>${graphSettings.yAxisName}</b>`, font: { color: '#0f172a', size: 14 } },
        gridcolor: gridSettings.majorColor,
        gridwidth: 1,
        zeroline: true,
        zerolinecolor: '#cbd5e1',
        zerolinewidth: 2,
        showgrid: true,
        type: isYLog ? 'log' : 'linear',
        tickmode: isYLog ? 'auto' : (gridSettings.yInterval ? 'linear' : 'auto'),
        dtick: isYLog ? undefined : gridSettings.yInterval,
        range: isYLog 
            ? [Math.log10(Math.max(yRange.start, 1e-12)), Math.log10(Math.max(yRange.end, 1e-12))] 
            : [yRange.start, yRange.end],
        minor: { 
            showgrid: gridSettings.showMinor, 
            gridcolor: gridSettings.minorColor, 
            gridwidth: 0.5,
            nticks: isYLog ? 9 : undefined
        },
        tickfont: { family: 'JetBrains Mono, monospace', size: 11, color: '#0f172a', weight: 'bold' },
        mirror: true,
        linecolor: '#0f172a',
        linewidth: 1.5,
        exponentformat: 'power'
      },
      shapes: shapes,
      annotations: annotations,
      paper_bgcolor: 'white',
      plot_bgcolor: 'white',
    };

    Plotly.react(currentPlotRef, traces, layout, { 
      responsive: true, 
      displayModeBar: false,
      scrollZoom: true
    });

    const plotElement = currentPlotRef as any;
    const hoverHandler = (data: any) => {
      if (data.points && data.points[0] && onHover) {
        onHover(data.points[0].x, data.points[0].y);
      }
    };

    plotElement.on('plotly_hover', hoverHandler);

    return () => {
      if (currentPlotRef && typeof Plotly !== 'undefined') {
        plotElement.removeListener('plotly_hover', hoverHandler);
        Plotly.purge(currentPlotRef);
      }
    };
  }, [functions, dataSets, xRange, yRange, graphType, gridSettings, graphSettings, predictionPoints, currentPrediction, onHover]);

  return (
    <div className="w-full h-full bg-white relative">
      <div ref={plotRef as any} className="w-full h-full" />
    </div>
  );
});

export default GraphView;