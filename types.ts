
export enum GraphType {
  LINEAR = 'LINEAR',
  LOG_LOG = 'LOG_LOG',
  SEMI_LOG_X = 'SEMI_LOG_X',
  SEMI_LOG_Y = 'SEMI_LOG_Y'
}

export interface AxisRange {
  start: number;
  end: number;
}

export type DataSourceType = 'function' | 'points';

export interface GraphFunction {
  id: string;
  type: DataSourceType;
  expression: string;
  points: string;     // format: "x,y,label; x,y,label"
  color: string;
  visible: boolean;
  showPoints: boolean;
  showTrendline?: boolean; 
  showEquation?: boolean; // New: Option to show the regression equation
  trendlineDegree?: number; // Degree of the best-fit polynomial (1=linear, 2=quadratic, etc.)
  smoothConnect?: boolean; // Option to connect points with a smooth spline
}

export interface PredictionPoint {
  id: string;
  x: number;
  y: number;
  label: string;
  color?: string;
  size?: number;
}

export interface GridSettings {
  majorColor: string;
  minorColor: string;
  showMinor: boolean;
  xInterval?: number;
  yInterval?: number;
}

export interface GraphSettings {
  title: string;
  xAxisName: string;
  yAxisName: string;
  predictedPointColor: string;
  markerSize: number;
  labelSize: number;
  labelColor: string;
  sieveMarkerColor: string;
  sieveMarkerSize: number;
}

export interface GraphDataPoint {
  x: number;
  y: number;
}
