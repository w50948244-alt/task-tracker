// charts.js
// --------------------------------------------------------------------------
// Gráfica de evolución de peso corporal, dibujada en SVG puro (sin
// librerías): una línea con área rellena, animación de "trazado" al
// cargar, y puntos interactivos (hover/touch) con el valor exacto.
// --------------------------------------------------------------------------

import { formatDate } from './utils.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

export function renderWeightChart(svgEl, emptyEl, spinnerEl, logs) {
  spinnerEl.hidden = true;

  if (!logs || logs.length === 0) {
    // OJO: para elementos <svg>, la propiedad ".hidden" NO refleja de forma
    // confiable el atributo "hidden" en todos los navegadores (a diferencia
    // de los elementos HTML normales), así que el CSS "[hidden]" puede
    // seguir aplicando "display:none" aunque .hidden ya lea "false". Usamos
    // toggleAttribute(), que manipula el atributo directamente y funciona
    // igual para cualquier tipo de elemento.
    svgEl.toggleAttribute('hidden', true);
    emptyEl.hidden = false;
    return;
  }

  emptyEl.hidden = true;
  svgEl.toggleAttribute('hidden', false);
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

  // Área rellena bajo la línea (aparece con un fundido suave).
  const areaPath = document.createElementNS(SVG_NS, 'path');
  const areaD =
    `M${points[0].x},${paddingTop + plotHeight} ` +
    points.map((p) => `L${p.x},${p.y}`).join(' ') +
    ` L${points[points.length - 1].x},${paddingTop + plotHeight} Z`;
  areaPath.setAttribute('d', areaD);
  areaPath.setAttribute('class', 'weight-area');
  areaPath.style.opacity = '0';
  svgEl.appendChild(areaPath);

  // Línea de la evolución, con animación de "trazado" progresivo.
  const linePath = document.createElementNS(SVG_NS, 'path');
  const lineD = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ');
  linePath.setAttribute('d', lineD);
  linePath.setAttribute('class', 'weight-line');
  svgEl.appendChild(linePath);

  // Tooltip (oculto hasta que se toca/pasa el mouse por un punto).
  const tooltip = document.createElementNS(SVG_NS, 'g');
  tooltip.setAttribute('class', 'chart-tooltip');
  tooltip.style.opacity = '0';
  const tooltipBg = document.createElementNS(SVG_NS, 'rect');
  tooltipBg.setAttribute('class', 'chart-tooltip-bg');
  tooltipBg.setAttribute('width', 56);
  tooltipBg.setAttribute('height', 26);
  tooltipBg.setAttribute('rx', 6);
  const tooltipValue = document.createElementNS(SVG_NS, 'text');
  tooltipValue.setAttribute('class', 'chart-tooltip-text');
  const tooltipDate = document.createElementNS(SVG_NS, 'text');
  tooltipDate.setAttribute('class', 'chart-tooltip-date');
  tooltip.append(tooltipBg, tooltipValue, tooltipDate);

  let activePoint = null;

  function showTooltip(p, circle) {
    if (activePoint) activePoint.classList.remove('is-active');
    activePoint = circle;
    circle.classList.add('is-active');

    const boxW = 56;
    const boxH = 26;
    let boxX = p.x - boxW / 2;
    boxX = Math.max(2, Math.min(width - boxW - 2, boxX));
    const boxY = Math.max(2, p.y - boxH - 12);

    tooltipBg.setAttribute('x', boxX);
    tooltipBg.setAttribute('y', boxY);
    tooltipValue.setAttribute('x', boxX + boxW / 2);
    tooltipValue.setAttribute('y', boxY + 11);
    tooltipValue.textContent = `${p.log.weight_kg} kg`;
    tooltipDate.setAttribute('x', boxX + boxW / 2);
    tooltipDate.setAttribute('y', boxY + 21);
    tooltipDate.textContent = formatDate(p.log.logged_at);

    tooltip.style.opacity = '1';
  }

  function hideTooltip() {
    if (activePoint) activePoint.classList.remove('is-active');
    activePoint = null;
    tooltip.style.opacity = '0';
  }

  // Puntos + etiquetas de fecha (solo primero, medio y último, para no saturar).
  const labelIndexes = new Set([0, points.length - 1, Math.floor(points.length / 2)]);
  points.forEach((p, i) => {
    const circle = document.createElementNS(SVG_NS, 'circle');
    circle.setAttribute('cx', p.x);
    circle.setAttribute('cy', p.y);
    circle.setAttribute('r', 3);
    circle.setAttribute('class', 'weight-point');
    circle.style.opacity = '0';
    svgEl.appendChild(circle);

    // Círculo invisible más grande encima, para que sea fácil tocar en
    // celular (hover en desktop, tap en touch) sin depender de acertarle
    // al puntito visible de pocos píxeles.
    const hitCircle = document.createElementNS(SVG_NS, 'circle');
    hitCircle.setAttribute('cx', p.x);
    hitCircle.setAttribute('cy', p.y);
    hitCircle.setAttribute('r', 10);
    hitCircle.setAttribute('class', 'weight-point-hit');
    hitCircle.addEventListener('pointerenter', () => showTooltip(p, circle));
    hitCircle.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'touch') return; // en touch, se cierra al tocar afuera
      hideTooltip();
    });
    hitCircle.addEventListener('click', (e) => {
      e.stopPropagation();
      if (activePoint === circle) hideTooltip();
      else showTooltip(p, circle);
    });
    svgEl.appendChild(hitCircle);

    if (labelIndexes.has(i)) {
      const label = document.createElementNS(SVG_NS, 'text');
      label.setAttribute('x', p.x);
      label.setAttribute('y', height - 6);
      label.setAttribute('class', 'weight-axis-label');
      label.textContent = formatDate(p.log.logged_at);
      svgEl.appendChild(label);
    }
  });

  svgEl.appendChild(tooltip);
  svgEl.addEventListener('click', hideTooltip); // tocar fuera de un punto cierra el tooltip

  // --- Animaciones de entrada ---
  // Trazado progresivo de la línea usando stroke-dasharray/offset.
  const lineLength = linePath.getTotalLength();
  linePath.style.strokeDasharray = String(lineLength);
  linePath.style.strokeDashoffset = String(lineLength);

  // Forzamos un reflow antes de animar, si no el navegador no anima el
  // primer cambio de estilo (arranca ya en la posición final).
  void linePath.getBoundingClientRect();

  linePath.style.transition = 'stroke-dashoffset 0.7s ease';
  linePath.style.strokeDashoffset = '0';

  areaPath.style.transition = 'opacity 0.5s ease 0.35s';
  areaPath.style.opacity = '1';

  const dots = svgEl.querySelectorAll('.weight-point');
  dots.forEach((dot, i) => {
    dot.style.transition = 'opacity 0.25s ease';
    dot.style.transitionDelay = `${0.15 + (i / Math.max(dots.length - 1, 1)) * 0.55}s`;
    dot.style.opacity = '1';
  });
}
