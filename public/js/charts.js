// charts.js
// --------------------------------------------------------------------------
// Gráfica de evolución de peso corporal, dibujada en SVG puro (sin
// librerías): una línea con área rellena y algunos puntos etiquetados.
// --------------------------------------------------------------------------

import { formatDate } from './utils.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

export function renderWeightChart(svgEl, emptyEl, spinnerEl, logs) {
  spinnerEl.hidden = true;

  if (!logs || logs.length === 0) {
    svgEl.hidden = true;
    emptyEl.hidden = false;
    return;
  }

  emptyEl.hidden = true;
  svgEl.hidden = false;
  svgEl.innerHTML = '';

  const width = 280;
  const height = 140;
  const paddingX = 16;
  const paddingTop = 16;
  const paddingBottom = 24;
  const plotWidth = width - paddingX * 2;
  const plotHeight = height - paddingTop - paddingBottom;

  const weights = logs.map((l) => l.weight_kg);
  const min = Math.min(...weights);
  const max = Math.max(...weights);
  const range = max - min || 1; // evita dividir por 0 si todos los pesos son iguales

  const points = logs.map((log, i) => {
    const x = logs.length === 1 ? paddingX + plotWidth / 2 : paddingX + (i / (logs.length - 1)) * plotWidth;
    const y = paddingTop + plotHeight - ((log.weight_kg - min) / range) * plotHeight;
    return { x, y, log };
  });

  // Área rellena bajo la línea.
  const areaPath = document.createElementNS(SVG_NS, 'path');
  const areaD =
    `M${points[0].x},${paddingTop + plotHeight} ` +
    points.map((p) => `L${p.x},${p.y}`).join(' ') +
    ` L${points[points.length - 1].x},${paddingTop + plotHeight} Z`;
  areaPath.setAttribute('d', areaD);
  areaPath.setAttribute('class', 'weight-area');
  svgEl.appendChild(areaPath);

  // Línea de la evolución.
  const linePath = document.createElementNS(SVG_NS, 'path');
  const lineD = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ');
  linePath.setAttribute('d', lineD);
  linePath.setAttribute('class', 'weight-line');
  svgEl.appendChild(linePath);

  // Puntos + etiquetas de fecha (solo primero, medio y último, para no saturar).
  const labelIndexes = new Set([0, points.length - 1, Math.floor(points.length / 2)]);
  points.forEach((p, i) => {
    const circle = document.createElementNS(SVG_NS, 'circle');
    circle.setAttribute('cx', p.x);
    circle.setAttribute('cy', p.y);
    circle.setAttribute('r', 3);
    circle.setAttribute('class', 'weight-point');
    svgEl.appendChild(circle);

    if (labelIndexes.has(i)) {
      const label = document.createElementNS(SVG_NS, 'text');
      label.setAttribute('x', p.x);
      label.setAttribute('y', height - 6);
      label.setAttribute('class', 'weight-axis-label');
      label.textContent = formatDate(p.log.logged_at);
      svgEl.appendChild(label);
    }
  });
}
