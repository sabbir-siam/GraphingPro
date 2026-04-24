export const evaluateFunction = (expression: string, x: number): number => {
  try {
    let sanitized = expression
      .replace(/\^/g, '**')
      .replace(/\blog\(/g, 'Math.log10(')
      .replace(/\bln\(/g, 'Math.log(')
      .replace(/\bsin\(/g, 'Math.sin(')
      .replace(/\bcos\(/g, 'Math.cos(')
      .replace(/\btan\(/g, 'Math.tan(')
      .replace(/\bexp\(/g, 'Math.exp(')
      .replace(/\bsqrt\(/g, 'Math.sqrt(')
      .replace(/\bpi\b/g, 'Math.PI')
      .replace(/\be\b/g, 'Math.E');

    const fn = new Function('x', `return ${sanitized};`);
    const result = fn(x);
    return isFinite(result) ? result : NaN;
  } catch (e) {
    return NaN;
  }
};

const solveLinearSystem = (A: number[][], B: number[]): number[] | null => {
  const n = B.length;
  for (let i = 0; i < n; i++) {
    let max = Math.abs(A[i][i]);
    let maxRow = i;
    for (let k = i + 1; k < n; k++) {
      if (Math.abs(A[k][i]) > max) {
        max = Math.abs(A[k][i]);
        maxRow = k;
      }
    }
    [A[i], A[maxRow]] = [A[maxRow], A[i]];
    [B[i], B[maxRow]] = [B[maxRow], B[i]];

    if (Math.abs(A[i][i]) < 1e-22) return null;

    for (let k = i + 1; k < n; k++) {
      const c = -A[k][i] / A[i][i];
      for (let j = i; j < n; j++) {
        if (i === j) A[k][j] = 0;
        else A[k][j] += c * A[i][j];
      }
      B[k] += c * B[i];
    }
  }

  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    x[i] = B[i] / A[i][i];
    for (let k = i - 1; k >= 0; k--) {
      B[k] -= A[k][i] * x[i];
    }
  }
  return x;
};

export const calculatePolynomialRegression = (x: number[], y: number[], degree: number, useLogX: boolean = false) => {
  let fitX = [...x];
  let fitY = [...y];

  if (useLogX) {
    const validIndices = x.map((val, i) => val > 0 ? i : -1).filter(i => i !== -1);
    fitX = validIndices.map(i => x[i]);
    fitY = validIndices.map(i => y[i]);
  }

  const n = fitX.length;
  const m = degree + 1;
  if (n < m) return null;

  const xPrime = useLogX ? fitX.map(val => Math.log10(val)) : [...fitX];
  
  const A: number[][] = Array.from({ length: m }, () => new Array(m).fill(0));
  const B: number[] = new Array(m).fill(0);

  for (let i = 0; i < m; i++) {
    for (let j = 0; j < m; j++) {
      let sum = 0;
      for (let k = 0; k < n; k++) {
        sum += Math.pow(xPrime[k], i + j);
      }
      A[i][j] = sum;
    }
    let sumY = 0;
    for (let k = 0; k < n; k++) {
      sumY += fitY[k] * Math.pow(xPrime[k], i);
    }
    B[i] = sumY;
  }

  const coefficients = solveLinearSystem(A, B);
  if (!coefficients) return null;

  let eqParts: string[] = [];
  const xLabel = useLogX ? "log10(x)" : "x";
  for (let i = coefficients.length - 1; i >= 0; i--) {
    const coeff = coefficients[i];
    if (Math.abs(coeff) < 1e-12 && i > 0) continue;
    
    let part = "";
    if (i === 0) {
      part = coeff.toPrecision(6);
    } else if (i === 1) {
      part = `${coeff.toPrecision(6)}${xLabel}`;
    } else {
      part = `${coeff.toPrecision(6)}${xLabel}^${i}`;
    }
    
    if (eqParts.length > 0 && coeff >= 0) {
      eqParts.push(`+ ${part}`);
    } else {
      eqParts.push(part);
    }
  }
  const equationString = `y = ${eqParts.join(" ")}`;

  return {
    coefficients,
    equationString,
    evaluate: (val: number) => {
      const v = useLogX ? Math.log10(val) : val;
      let res = 0;
      for (let i = 0; i < coefficients.length; i++) {
        res += coefficients[i] * Math.pow(v, i);
      }
      return res;
    }
  };
};

/**
 * Fritsch-Carlson Monotone Cubic Spline
 * Crucial for Geotechnical Engineering: Prevents overshoot and ensures 
 * monotonicity matches the data points in the plot space.
 */
export const createMonotoneSpline = (x: number[], y: number[], isLogX: boolean = false, isLogY: boolean = false) => {
  let fitX = [...x];
  let fitY = [...y];

  if (isLogX || isLogY) {
    const validIndices = x.map((vx, i) => {
      const vy = y[i];
      const xValid = !isLogX || vx > 0;
      const yValid = !isLogY || vy > 0;
      return (xValid && yValid) ? i : -1;
    }).filter(i => i !== -1);
    
    fitX = validIndices.map(i => x[i]);
    fitY = validIndices.map(i => y[i]);
  }

  const n = fitX.length;
  if (n < 2) return null;

  // Work in plot space coordinates
  const px = isLogX ? fitX.map(v => Math.log10(v)) : [...fitX];
  const py = isLogY ? fitY.map(v => Math.log10(v)) : [...fitY];

  const dx = new Array(n - 1);
  const dy = new Array(n - 1);
  const slope = new Array(n - 1);
  for (let i = 0; i < n - 1; i++) {
    dx[i] = px[i + 1] - px[i];
    dy[i] = py[i + 1] - py[i];
    slope[i] = dy[i] / dx[i];
  }

  const m = new Array(n);
  m[0] = slope[0];
  for (let i = 1; i < n - 1; i++) {
    m[i] = (slope[i - 1] + slope[i]) / 2;
  }
  m[n - 1] = slope[n - 2];

  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(slope[i]) < 1e-12) {
      m[i] = 0;
      m[i + 1] = 0;
    } else {
      const a = m[i] / slope[i];
      const b = m[i + 1] / slope[i];
      const h = Math.hypot(a, b);
      if (h > 3) {
        const t = 3 / h;
        m[i] = t * a * slope[i];
        m[i + 1] = t * b * slope[i];
      }
    }
  }

  return (valX: number) => {
    const v = isLogX ? Math.log10(valX) : valX;
    let i = 0;
    // Find segment
    while (i < n - 2 && v > px[i + 1]) i++;

    const h = px[i + 1] - px[i];
    const t = (v - px[i]) / h;
    const t2 = t * t;
    const t3 = t2 * t;

    const resY = (2 * t3 - 3 * t2 + 1) * py[i] +
                 (t3 - 2 * t2 + t) * h * m[i] +
                 (-2 * t3 + 3 * t2) * py[i + 1] +
                 (t3 - t2) * h * m[i + 1];

    return isLogY ? Math.pow(10, resY) : resY;
  };
};

export const interpolateX = (targetY: number, xPoints: number[], yPoints: number[], isLogX: boolean = false, isLogY: boolean = false): number | null => {
  if (xPoints.length < 2) return null;
  
  for (let i = 0; i < yPoints.length - 1; i++) {
    const y1 = yPoints[i];
    const y2 = yPoints[i+1];
    const x1 = xPoints[i];
    const x2 = xPoints[i+1];

    const minY = Math.min(y1, y2);
    const maxY = Math.max(y1, y2);

    if (targetY >= minY && targetY <= maxY) {
      if (Math.abs(y2 - y1) < 1e-16) return x1;
      
      let t;
      if (isLogY && y1 > 0 && y2 > 0 && targetY > 0) {
        t = (Math.log10(targetY) - Math.log10(y1)) / (Math.log10(y2) - Math.log10(y1));
      } else {
        t = (targetY - y1) / (y2 - y1);
      }
      
      if (isLogX && x1 > 0 && x2 > 0) {
        return Math.pow(10, Math.log10(x1) + t * (Math.log10(x2) - Math.log10(x1)));
      } else {
        return x1 + t * (x2 - x1);
      }
    }
  }
  return null;
};

export const interpolateY = (targetX: number, xPoints: number[], yPoints: number[], isLogX: boolean = false, isLogY: boolean = false): number | null => {
  if (xPoints.length < 2) return null;
  for (let i = 0; i < xPoints.length - 1; i++) {
    const x1 = xPoints[i];
    const x2 = xPoints[i+1];
    const y1 = yPoints[i];
    const y2 = yPoints[i+1];

    const minX = Math.min(x1, x2);
    const maxX = Math.max(x1, x2);

    if (targetX >= minX && targetX <= maxX) {
      if (Math.abs(x2 - x1) < 1e-16) return y1;
      
      let t;
      if (isLogX && x1 > 0 && x2 > 0 && targetX > 0) {
        t = (Math.log10(targetX) - Math.log10(x1)) / (Math.log10(x2) - Math.log10(x1));
      } else {
        t = (targetX - x1) / (x2 - x1);
      }
      
      if (isLogY && y1 > 0 && y2 > 0) {
        return Math.pow(10, Math.log10(y1) + t * (Math.log10(y2) - Math.log10(y1)));
      } else {
        return y1 + t * (y2 - y1);
      }
    }
  }
  return null;
};

export const findYFromX = (expression: string, x: number): number => {
  return evaluateFunction(expression, x);
};

export const findXFromY = (
  expression: string, 
  targetY: number, 
  xRange: [number, number], 
  isLogX: boolean = false,
  isLogY: boolean = false
): number | null => {
  const [start, end] = xRange;
  const xMin = Math.min(start, end);
  const xMax = Math.max(start, end);

  const steps1 = 3000;
  let bestX = xMin;
  let minDiff = Infinity;

  const logStart = isLogX ? Math.log10(xMin) : 0;
  const logEnd = isLogX ? Math.log10(xMax) : 0;

  for (let i = 0; i <= steps1; i++) {
    let currentX;
    if (isLogX) {
      currentX = Math.pow(10, logStart + (i / steps1) * (logEnd - logStart));
    } else {
      currentX = xMin + (i * (xMax - xMin)) / steps1;
    }
    
    const currentY = evaluateFunction(expression, currentX);
    if (!isNaN(currentY)) {
      let diff;
      if (isLogY && currentY > 0 && targetY > 0) {
        diff = Math.abs(Math.log10(currentY) - Math.log10(targetY));
      } else {
        diff = Math.abs(currentY - targetY);
      }

      if (diff < minDiff) {
        minDiff = diff;
        bestX = currentX;
      }
    }
  }

  const steps2 = 2000;
  let refinedBestX = bestX;
  let localMinDiff = minDiff;
  const windowFactor = 0.02; 

  if (isLogX) {
    const logBest = Math.log10(bestX);
    const logWin = 0.05; 
    for (let i = 0; i <= steps2; i++) {
      const currentLogX = (logBest - logWin) + (i / steps2) * (logWin * 2);
      const currentX = Math.pow(10, currentLogX);
      const currentY = evaluateFunction(expression, currentX);
      if (!isNaN(currentY)) {
        let diff;
        if (isLogY && currentY > 0 && targetY > 0) {
          diff = Math.abs(Math.log10(currentY) - Math.log10(targetY));
        } else {
          diff = Math.abs(currentY - targetY);
        }
        if (diff < localMinDiff) {
          localMinDiff = diff;
          refinedBestX = currentX;
        }
      }
    }
  } else {
    const totalRange = Math.abs(xMax - xMin);
    const win = totalRange * windowFactor;
    for (let i = 0; i <= steps2; i++) {
      const currentX = (bestX - win) + (i / steps2) * (win * 2);
      const currentY = evaluateFunction(expression, currentX);
      if (!isNaN(currentY)) {
        let diff;
        if (isLogY && currentY > 0 && targetY > 0) {
          diff = Math.abs(Math.log10(currentY) - Math.log10(targetY));
        } else {
          diff = Math.abs(currentY - targetY);
        }
        if (diff < localMinDiff) {
          localMinDiff = diff;
          refinedBestX = currentX;
        }
      }
    }
  }

  const threshold = 5.0; 
  return localMinDiff < threshold ? refinedBestX : null;
};
