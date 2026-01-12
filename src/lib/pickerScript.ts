/**
 * Element picker script - injected into iframes to enable element selection
 * Similar to Chrome DevTools element inspector
 */

export function getPickerScript(): string {
  return `
(function() {
  // Avoid re-initializing
  if (window.__odPickerActive) return;
  window.__odPickerActive = true;

  // Create highlight overlay
  const overlay = document.createElement('div');
  overlay.id = '__od-picker-overlay';
  overlay.style.cssText = \`
    position: fixed;
    pointer-events: none;
    z-index: 999999;
    border: 2px solid #8b5cf6;
    background: rgba(139, 92, 246, 0.1);
    transition: all 0.1s ease;
    display: none;
  \`;
  document.body.appendChild(overlay);

  // Create tooltip for element info
  const tooltip = document.createElement('div');
  tooltip.id = '__od-picker-tooltip';
  tooltip.style.cssText = \`
    position: fixed;
    z-index: 999999;
    background: #1f2937;
    color: white;
    padding: 4px 8px;
    border-radius: 4px;
    font-size: 12px;
    font-family: system-ui, sans-serif;
    pointer-events: none;
    display: none;
    max-width: 300px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  \`;
  document.body.appendChild(tooltip);

  let hoveredElement = null;

  function getElementSelector(el) {
    if (el.id) return '#' + el.id;

    let selector = el.tagName.toLowerCase();
    if (el.className && typeof el.className === 'string') {
      const classes = el.className.trim().split(/\\s+/).filter(c => !c.startsWith('__od-'));
      if (classes.length > 0) {
        selector += '.' + classes.slice(0, 2).join('.');
      }
    }
    return selector;
  }

  function getComputedStyles(el) {
    const computed = window.getComputedStyle(el);
    const styles = {};

    // Key properties to capture
    const props = [
      'display', 'position', 'width', 'height', 'minWidth', 'minHeight', 'maxWidth', 'maxHeight',
      'margin', 'marginTop', 'marginRight', 'marginBottom', 'marginLeft',
      'padding', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
      'background', 'backgroundColor', 'backgroundImage', 'backgroundSize', 'backgroundPosition',
      'border', 'borderTop', 'borderRight', 'borderBottom', 'borderLeft',
      'borderRadius', 'borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomLeftRadius', 'borderBottomRightRadius',
      'boxShadow',
      'color', 'fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing',
      'textAlign', 'textDecoration', 'textTransform',
      'flexDirection', 'justifyContent', 'alignItems', 'alignSelf', 'flexWrap', 'flexGrow', 'flexShrink', 'gap',
      'gridTemplateColumns', 'gridTemplateRows', 'gridGap',
      'opacity', 'overflow', 'overflowX', 'overflowY', 'cursor', 'zIndex',
      'top', 'right', 'bottom', 'left',
      'transform', 'transition'
    ];

    props.forEach(prop => {
      const cssProp = prop.replace(/([A-Z])/g, '-$1').toLowerCase();
      const value = computed.getPropertyValue(cssProp);
      if (value && value !== 'none' && value !== 'normal' && value !== 'auto' && value !== '0px' && value !== 'rgba(0, 0, 0, 0)') {
        styles[cssProp] = value;
      }
    });

    return styles;
  }

  function getAllStyles(rootEl) {
    let allCss = '';
    let counter = 0;

    function processElement(el, depth) {
      if (!el || el.nodeType !== 1) return;

      const styles = getComputedStyles(el);
      const uniqueClass = 'od-el-' + counter++;

      // Add unique class to element
      el.classList.add(uniqueClass);

      // Generate CSS for this element
      let css = '.' + uniqueClass + ' {\\n';
      for (const [prop, value] of Object.entries(styles)) {
        css += '  ' + prop + ': ' + value + ';\\n';
      }
      css += '}\\n';
      allCss += css;

      // Process children
      for (const child of el.children) {
        processElement(child, depth + 1);
      }
    }

    // Clone element to avoid modifying original
    const clone = rootEl.cloneNode(true);
    processElement(clone, 0);

    return { html: clone.outerHTML, css: allCss };
  }

  function handleMouseMove(e) {
    const target = e.target;

    // Ignore our own elements
    if (target.id && target.id.startsWith('__od-')) return;

    hoveredElement = target;

    const rect = target.getBoundingClientRect();
    overlay.style.display = 'block';
    overlay.style.top = rect.top + 'px';
    overlay.style.left = rect.left + 'px';
    overlay.style.width = rect.width + 'px';
    overlay.style.height = rect.height + 'px';

    // Position tooltip
    tooltip.textContent = getElementSelector(target);
    tooltip.style.display = 'block';

    let tooltipTop = rect.top - 28;
    if (tooltipTop < 4) tooltipTop = rect.bottom + 4;

    let tooltipLeft = rect.left;
    if (tooltipLeft + 300 > window.innerWidth) {
      tooltipLeft = window.innerWidth - 304;
    }

    tooltip.style.top = tooltipTop + 'px';
    tooltip.style.left = tooltipLeft + 'px';
  }

  function handleClick(e) {
    e.preventDefault();
    e.stopPropagation();

    if (!hoveredElement || hoveredElement.id?.startsWith('__od-')) return;

    const rect = hoveredElement.getBoundingClientRect();
    const selector = getElementSelector(hoveredElement);

    // Get HTML with unique classes and all computed styles
    const { html, css } = getAllStyles(hoveredElement);

    window.parent.postMessage({
      type: 'od-element-selected',
      html: html,
      selector: selector,
      styles: css,
      boundingRect: {
        width: Math.round(rect.width),
        height: Math.round(rect.height)
      }
    }, '*');

    cleanup();
  }

  function handleKeyDown(e) {
    if (e.key === 'Escape') {
      window.parent.postMessage({ type: 'od-picker-cancelled' }, '*');
      cleanup();
    }
  }

  function cleanup() {
    window.__odPickerActive = false;
    document.removeEventListener('mousemove', handleMouseMove, true);
    document.removeEventListener('click', handleClick, true);
    document.removeEventListener('keydown', handleKeyDown, true);
    overlay.remove();
    tooltip.remove();
    document.body.style.cursor = '';
  }

  // Set crosshair cursor
  document.body.style.cursor = 'crosshair';

  // Add event listeners
  document.addEventListener('mousemove', handleMouseMove, true);
  document.addEventListener('click', handleClick, true);
  document.addEventListener('keydown', handleKeyDown, true);
})();
`;
}

/**
 * Injects the picker script into an iframe's contentDocument
 */
export function injectPicker(iframe: HTMLIFrameElement): boolean {
  try {
    const doc = iframe.contentDocument;
    if (!doc) return false;

    const script = doc.createElement("script");
    script.textContent = getPickerScript();
    doc.body.appendChild(script);
    return true;
  } catch (error) {
    console.error("Failed to inject picker script:", error);
    return false;
  }
}

/**
 * Deactivates the picker in an iframe
 */
export function deactivatePicker(iframe: HTMLIFrameElement): boolean {
  try {
    const doc = iframe.contentDocument;
    if (!doc) return false;

    const script = doc.createElement("script");
    script.textContent = `
      if (window.__odPickerActive) {
        window.__odPickerActive = false;
        document.body.style.cursor = '';
        const overlay = document.getElementById('__od-picker-overlay');
        const tooltip = document.getElementById('__od-picker-tooltip');
        if (overlay) overlay.remove();
        if (tooltip) tooltip.remove();
      }
    `;
    doc.body.appendChild(script);
    return true;
  } catch (error) {
    console.error("Failed to deactivate picker:", error);
    return false;
  }
}
