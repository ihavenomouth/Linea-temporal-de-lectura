const DECADES = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90];
    let allBooks = [];
    let pinnedNode = null;

    // Manejo de tema Claro / Oscuro
    function initTheme() {
      const savedTheme = localStorage.getItem('timeline_theme') || 'dark';
      setTheme(savedTheme);

      const toggleBtn = document.getElementById('themeToggleBtn');
      toggleBtn.addEventListener('click', () => {
        const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
        const nextTheme = currentTheme === 'dark' ? 'light' : 'dark';
        setTheme(nextTheme);
      });
    }

    function setTheme(theme) {
      document.documentElement.setAttribute('data-theme', theme);
      localStorage.setItem('timeline_theme', theme);
      const label = document.getElementById('themeLabel');
      if (label) {
        label.textContent = theme === 'dark' ? 'Modo claro' : 'Modo oscuro';
      }
    }

    // Conversión a números romanos
    function toRoman(num) {
      if (num <= 0) return String(num);
      const lookup = [
        [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'],
        [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
        [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']
      ];
      let res = '';
      for (const [val, syb] of lookup) {
        while (num >= val) {
          res += syb;
          num -= val;
        }
      }
      return res;
    }

    // Calcula de forma dinámica el siglo para CUALQUIER año
    function getCenturyForYear(year) {
      if (year >= 0) {
        const baseYear = Math.floor(year / 100) * 100;
        const centuryNum = Math.floor(baseYear / 100) + 1;
        const roman = toRoman(centuryNum);
        const range = baseYear === 0 ? '1 — 99' : `${baseYear} — ${baseYear + 99}`;
        return {
          id: `century_${baseYear}`,
          sortKey: baseYear,
          name: `Siglo ${roman}`,
          range: range,
          baseYear: baseYear,
          endYear: baseYear + 99
        };
      } else {
        const baseYear = Math.floor(year / 100) * 100;
        const centuryNum = Math.abs(baseYear / 100);
        const roman = toRoman(centuryNum);
        const absBase = Math.abs(baseYear);
        const absEnd = absBase - 99;
        return {
          id: `century_bc_${Math.abs(baseYear)}`,
          sortKey: baseYear,
          name: `Siglo ${roman} a.C.`,
          range: `${absBase} a.C. — ${absEnd} a.C.`,
          baseYear: baseYear,
          endYear: baseYear + 99
        };
      }
    }

    // Extractor de año
    function extractYear(dateStr) {
      if (dateStr === null || dateStr === undefined) return null;
      const str = String(dateStr).trim();
      const matches = str.match(/-?\d+/g);
      if (!matches) return null;
      for (let i = matches.length - 1; i >= 0; i--) {
        const m = matches[i];
        if (m.length === 4 || parseInt(m) < 0) {
          return parseInt(m);
        }
      }
      return parseInt(matches[matches.length - 1]);
    }

    // Parser RFC 4180 de CSV
    function parseCSV(text) {
      const rows = [];
      let currentRow = [];
      let currentField = '';
      let insideQuotes = false;
      
      if (text.charCodeAt(0) === 0xFEFF) {
        text = text.slice(1);
      }

      for (let i = 0; i < text.length; i++) {
        const char = text[i];
        const nextChar = text[i + 1];

        if (char === '"') {
          if (insideQuotes && nextChar === '"') {
            currentField += '"';
            i++;
          } else {
            insideQuotes = !insideQuotes;
          }
        } else if (char === ',' && !insideQuotes) {
          currentRow.push(currentField.trim());
          currentField = '';
        } else if ((char === '\r' || char === '\n') && !insideQuotes) {
          if (char === '\r' && nextChar === '\n') {
            i++;
          }
          currentRow.push(currentField.trim());
          if (currentRow.some(f => f.length > 0)) {
            rows.push(currentRow);
          }
          currentRow = [];
          currentField = '';
        } else {
          currentField += char;
        }
      }
      
      if (currentField.length > 0 || currentRow.length > 0) {
        currentRow.push(currentField.trim());
        if (currentRow.some(f => f.length > 0)) {
          rows.push(currentRow);
        }
      }

      if (rows.length === 0) return [];

      // La cabecera es opcional: si la primera fila parece una cabecera
      // (contiene al menos dos de las columnas título/autor/fecha) se salta;
      // si no, se asume que todas las filas son datos y en orden título, autor, fecha.
      const firstRow = rows[0].map(h => h.toLowerCase().trim());
      const titleHeader = firstRow.findIndex(h => h.includes('título') || h.includes('titulo') || h.includes('title'));
      const authorHeader = firstRow.findIndex(h => h.includes('autor') || h.includes('author'));
      const dateHeader = firstRow.findIndex(h => h.includes('fecha') || h.includes('date') || h.includes('publicaci'));
      const hasHeader = [titleHeader, authorHeader, dateHeader].filter(idx => idx !== -1).length >= 2;

      let titleIdx = 0;
      let authorIdx = 1;
      let dateIdx = 2;
      let dataStart = 0;

      if (hasHeader) {
        if (titleHeader !== -1) titleIdx = titleHeader;
        if (authorHeader !== -1) authorIdx = authorHeader;
        if (dateHeader !== -1) dateIdx = dateHeader;
        dataStart = 1;
      }

      const books = [];
      for (let i = dataStart; i < rows.length; i++) {
        const row = rows[i];
        if (row.length <= Math.max(titleIdx, authorIdx, dateIdx)) continue;
        const title = row[titleIdx] || '';
        const author = row[authorIdx] || '';
        const date = row[dateIdx] || '';
        const year = extractYear(date);

        if (title && year !== null) {
          books.push({
            id: i,
            title,
            author,
            date,
            year
          });
        }
      }
      return books;
    }

    // Renderizado dinámico de las líneas temporales
    function renderTimelines() {
      const container = document.getElementById('timelineStack');
      container.innerHTML = '';

      if (allBooks.length === 0) {
        container.innerHTML = '<div style="text-align: center; padding: 4rem 1rem; color: var(--row-text-muted); font-weight: 300;">No hay obras para mostrar. Usa «Cargar CSV» para seleccionar el archivo <strong>datos.csv</strong>.</div>';
        document.getElementById('totalBadge').textContent = '0 obras catalogadas';
        return;
      }

      const centuryMap = new Map();

      allBooks.forEach(book => {
        if (book.year === null || book.year === undefined) return;
        const century = getCenturyForYear(book.year);
        if (!centuryMap.has(century.id)) {
          centuryMap.set(century.id, {
            info: century,
            books: []
          });
        }
        centuryMap.get(century.id).books.push(book);
      });

      const sortedCenturies = Array.from(centuryMap.values()).sort((a, b) => a.info.sortKey - b.info.sortKey);
      let totalBooksRendered = 0;

      sortedCenturies.forEach(entry => {
        const century = entry.info;
        const centuryBooks = entry.books;

        if (centuryBooks.length === 0) return;
        totalBooksRendered += centuryBooks.length;

        const yearGroups = {};
        centuryBooks.forEach(b => {
          if (!yearGroups[b.year]) {
            yearGroups[b.year] = [];
          }
          yearGroups[b.year].push(b);
        });

        const row = document.createElement('section');
        row.className = 'century-row';
        row.id = `row-${century.id}`;

        // Columna Izquierda: Siglo y años
        const labelCol = document.createElement('div');
        labelCol.className = 'century-label';
        labelCol.setAttribute('data-count', `${centuryBooks.length} obras`);
        labelCol.innerHTML = `
          <div class="century-name">${century.name}</div>
          <div class="century-years">${century.range}</div>
        `;

        // Columna Central: Eje temporal
        const trackWrapper = document.createElement('div');
        trackWrapper.className = 'timeline-track-wrapper';

        // Eje de Décadas superior
        const decadesAxis = document.createElement('div');
        decadesAxis.className = 'decades-axis';

        DECADES.forEach(decadeVal => {
          const tick = document.createElement('div');
          tick.className = 'decade-tick-mark';
          tick.style.left = `${decadeVal}%`;

          const numSpan = document.createElement('span');
          numSpan.className = 'decade-label';
          numSpan.textContent = decadeVal;

          const tickLine = document.createElement('span');
          tickLine.className = 'decade-tick-line';

          tick.appendChild(numSpan);
          tick.appendChild(tickLine);
          decadesAxis.appendChild(tick);
        });

        // Línea base horizontal
        const axisLine = document.createElement('div');
        axisLine.className = 'axis-line';

        // Círculos por cada año
        Object.keys(yearGroups).forEach(yearStr => {
          const year = parseInt(yearStr);
          const booksInYear = yearGroups[year];
          const count = booksInYear.length;

          const offset = year - century.baseYear;
          const leftPercent = Math.min(Math.max((offset / 100) * 100, 0), 100);

          const node = document.createElement('div');
          node.className = `book-node ${count > 1 ? 'multi' : 'single'}`;
          node.style.left = `${leftPercent}%`;
          node.dataset.year = year;
          node.dataset.books = JSON.stringify(booksInYear);

          if (count > 1) {
            node.textContent = count;
          }

          node.addEventListener('mouseenter', () => {
            if (!pinnedNode) {
              showPopover(node, year, booksInYear);
            }
          });

          node.addEventListener('mouseleave', () => {
            if (!pinnedNode) {
              scheduleHidePopover();
            }
          });

          node.addEventListener('click', (e) => {
            e.stopPropagation();
            if (pinnedNode === node) {
              pinnedNode = null;
              node.classList.remove('active-node');
              hidePopover();
            } else {
              if (pinnedNode) pinnedNode.classList.remove('active-node');
              pinnedNode = node;
              node.classList.add('active-node');
              showPopover(node, year, booksInYear);
            }
          });

          axisLine.appendChild(node);
        });

        trackWrapper.appendChild(decadesAxis);
        trackWrapper.appendChild(axisLine);

        // Columna Derecha: Contador de obras
        const counterCol = document.createElement('div');
        counterCol.className = 'century-counter';
        counterCol.innerHTML = `
          <div class="counter-value">${centuryBooks.length}</div>
          <div class="counter-label">${centuryBooks.length === 1 ? 'obra' : 'obras'}</div>
        `;

        row.appendChild(labelCol);
        row.appendChild(trackWrapper);
        row.appendChild(counterCol);
        container.appendChild(row);
      });

      document.getElementById('totalBadge').textContent = `${totalBooksRendered} obras catalogadas`;
    }

    // POPOVER
    const popover = document.getElementById('popover');
    const popoverYear = document.getElementById('popoverYear');
    const popoverCount = document.getElementById('popoverCount');
    const popoverBooks = document.getElementById('popoverBooks');
    let hideTimeout = null;

    function formatYear(year) {
      if (year < 0) {
        return `${Math.abs(year)} a.C.`;
      }
      return `Año ${year}`;
    }

    function showPopover(node, year, books) {
      clearTimeout(hideTimeout);

      popoverYear.textContent = formatYear(year);
      popoverCount.textContent = books.length === 1 ? '1 obra' : `${books.length} obras`;

      popoverBooks.innerHTML = books.map(b => `
        <div class="popover-book-item" data-book-id="${b.id}">
          <div class="popover-book-title">${escapeHTML(b.title)}</div>
          <div class="popover-book-author">${escapeHTML(b.author)}</div>
          <div class="popover-book-date">Publicación original: <strong>${escapeHTML(b.date)}</strong></div>
        </div>
      `).join('');

      const rect = node.getBoundingClientRect();
      const popoverWidth = 350;
      let left = rect.left + rect.width / 2 - popoverWidth / 2;
      let top = rect.top - 12;

      if (left < 16) left = 16;
      if (left + popoverWidth > window.innerWidth - 16) {
        left = window.innerWidth - popoverWidth - 16;
      }

      popover.style.left = `${left}px`;
      popover.style.top = `${top}px`;
      popover.classList.add('visible');

      const popoverRect = popover.getBoundingClientRect();
      if (popoverRect.top < 10) {
        top = rect.bottom + 12;
        popover.style.top = `${top}px`;
      } else {
        top = rect.top - popoverRect.height - 10;
        popover.style.top = `${top}px`;
      }
    }

    function scheduleHidePopover() {
      clearTimeout(hideTimeout);
      hideTimeout = setTimeout(() => {
        if (!pinnedNode) {
          hidePopover();
        }
      }, 150);
    }

    function hidePopover() {
      popover.classList.remove('visible');
    }

    popover.addEventListener('mouseenter', () => {
      clearTimeout(hideTimeout);
    });

    popover.addEventListener('mouseleave', () => {
      if (!pinnedNode) {
        scheduleHidePopover();
      }
    });

    function setupGlobalClicks() {
      document.addEventListener('click', (e) => {
        if (!popover.contains(e.target)) {
          if (pinnedNode) {
            pinnedNode.classList.remove('active-node');
            pinnedNode = null;
          }
          hidePopover();
        }
      });
    }

    function setupFileInput() {
      const input = document.getElementById('csvFileInput');
      const notice = document.getElementById('statusNotice');

      input.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (event) => {
          try {
            const csvText = event.target.result;
            const parsedBooks = parseCSV(csvText);

            if (parsedBooks.length === 0) {
              alert('No se pudieron extraer obras válidas del archivo CSV seleccionado.');
              return;
            }

            allBooks = parsedBooks;
            renderTimelines();

            notice.textContent = `Archivo "${file.name}" cargado con éxito (${parsedBooks.length} obras).`;
          } catch (err) {
            console.error('Error al procesar el archivo CSV:', err);
            alert('Error al leer el archivo CSV: ' + err.message);
          }
        };

        reader.readAsText(file, 'utf-8');
      });
    }

    function escapeHTML(str) {
      if (!str) return '';
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function init() {
      initTheme();
      // Sin datos precargados: hay que seleccionar datos.csv con el botón "Cargar CSV".
      allBooks = [];
      renderTimelines();
      setupFileInput();
      setupGlobalClicks();
    }

    window.addEventListener('DOMContentLoaded', init);
