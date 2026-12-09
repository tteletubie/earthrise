(() => {
    function element(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text != null) node.textContent = text;
        return node;
    }

    function createLink(label, iconName, href, className) {
        const link = element('a', className);
        link.href = href;
        const icon = element('i', 'log-out-icon');
        icon.dataset.lucide = iconName;
        icon.setAttribute('aria-hidden', 'true');
        link.append(icon, element('span', 'etiqueta5', label));
        return link;
    }

    function activitySummary(book) {
        const type = book.actividad_tipo || 'conversacion';
        const itemCount = ['memorama', 'vocabulario', 'ordena-historia'].includes(type)
            ? JSON.parse(book.actividad_contenido || '[]').length
            : book.cantidad_preguntas;
        const itemName = type === 'ordena-historia'
            ? 'escenas'
            : ['memorama', 'vocabulario'].includes(type) ? 'parejas' : 'preguntas';
        const typeName = {
            conversacion: 'Preguntas para conversar',
            prediccion: 'Predicción',
            pausa: 'Pausa para pensar',
            'busca-pista': 'Busca la pista',
            'ordena-historia': 'Ordena la historia',
            vocabulario: 'Vocabulario',
            perspectivas: 'Dos puntos de vista',
            'final-alternativo': 'Final alternativo',
            'ticket-salida': 'Ticket de salida',
            memorama: 'Memorama'
        }[type] || 'Actividad';
        return { type, typeName, itemCount, itemName };
    }

    function initialize(app, navigate, params = new URLSearchParams()) {
        const rows = app.querySelector('#activity-rows');
        const search = app.querySelector('#activity-search');
        const filter = app.querySelector('#activity-filter');
        const empty = app.querySelector('#activities-empty');
        const message = app.querySelector('#activities-message');
        const pagination = app.querySelector('#activity-pagination');
        const paginationRange = app.querySelector('#activity-pagination-range');
        const pageNumbers = app.querySelector('#activity-page-numbers');
        const previousPage = pagination?.querySelector('[data-page-previous]');
        const nextPage = pagination?.querySelector('[data-page-next]');
        let books = [];
        let filteredCount = 0;
        let currentPage = 1;
        let pageSize = 8;

        const showMessage = (text, isError = false) => {
            message.textContent = text;
            message.hidden = !text;
            message.classList.toggle('is-error', isError);
        };

        const getPageSize = () => {
            if (window.matchMedia('(max-width: 600px)').matches) return 4;
            if (window.matchMedia('(max-width: 800px)').matches) return 6;
            return 8;
        };

        const renderPageNumbers = (totalPages) => {
            if (!pageNumbers) return;
            const maxVisiblePages = window.matchMedia('(max-width: 600px)').matches ? 3 : 5;
            let visiblePages;
            if (totalPages <= maxVisiblePages) {
                visiblePages = Array.from({ length: totalPages }, (_, index) => index + 1);
            } else if (maxVisiblePages === 3) {
                visiblePages = [...new Set([1, currentPage, totalPages])].sort((a, b) => a - b);
            } else {
                visiblePages = [...new Set([1, currentPage - 1, currentPage, currentPage + 1, totalPages])]
                    .filter((page) => page >= 1 && page <= totalPages)
                    .sort((a, b) => a - b);
            }

            const controls = [];
            let previous = 0;
            visiblePages.forEach((page) => {
                if (page - previous > 1) {
                    const ellipsis = element('span', 'admin-page-ellipsis', '…');
                    ellipsis.setAttribute('aria-hidden', 'true');
                    controls.push(ellipsis);
                }
                const button = element('button', null, String(page));
                button.type = 'button';
                button.dataset.page = String(page);
                button.setAttribute('aria-label', `Página ${page}`);
                if (page === currentPage) button.setAttribute('aria-current', 'page');
                controls.push(button);
                previous = page;
            });
            pageNumbers.replaceChildren(...controls);
        };

        const render = (animateRows = false) => {
            const query = search.value.trim().toLocaleLowerCase();
            const mode = filter.value;
            const filtered = books.filter((book) => {
                const hasActivity = Boolean(book.id_actividad);
                const matchesQuery = `${book.titulo} ${book.autor || ''} ${book.actividad_titulo || ''}`
                    .toLocaleLowerCase().includes(query);
                return matchesQuery
                    && (mode !== 'with-activity' || hasActivity)
                    && (mode !== 'without-activity' || !hasActivity);
            });

            filteredCount = filtered.length;
            const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
            currentPage = Math.min(currentPage, totalPages);
            const firstIndex = filtered.length ? (currentPage - 1) * pageSize : 0;
            const lastIndex = Math.min(firstIndex + pageSize, filtered.length);
            const visibleBooks = filtered.slice(firstIndex, lastIndex);

            rows.replaceChildren();
            visibleBooks.forEach((book, index) => {
                const row = element('div', index % 2 === 0 ? 'fila-de-libro' : 'fila-de-libro2');
                const identity = element('div', 'identificacin-del-libro');
                const cover = book.portada_url
                    ? element('img', 'catalog-cover')
                    : element('div', 'portada-abreviada');
                if (book.portada_url) {
                    cover.src = book.portada_url;
                    cover.alt = '';
                } else {
                    const icon = element('i', 'sprout-icon');
                    icon.dataset.lucide = 'book-open';
                    icon.setAttribute('aria-hidden', 'true');
                    cover.append(icon);
                }
                identity.append(cover);
                const title = element('div', 'ttulo-y-autor');
                const activity = book.id_actividad ? activitySummary(book) : null;
                title.append(element('div', 'etiqueta3', book.titulo));
                title.append(element(
                    'div',
                    'descripcin14',
                    book.actividad_titulo && activity
                        ? `${book.actividad_titulo} · ${activity.typeName}`
                        : book.autor || 'Sin actividad asociada'
                ));
                identity.append(title);
                row.append(identity);
                row.append(element('div', 'descripcin15', book.grado || '—'));
                row.append(element(
                    'div',
                    'descripcin17',
                    activity
                        ? `${activity.itemCount} ${activity.itemName}`
                        : '—'
                ));

                const stateWrap = element('div', 'estado-de-publicacin');
                const stateBadge = element('div', book.id_actividad ? 'etiqueta16' : 'etiqueta36');
                stateBadge.append(element(
                    'span',
                    'etiqueta5',
                    book.id_actividad ? 'Configurada' : 'Pendiente'
                ));
                stateWrap.append(stateBadge);
                row.append(stateWrap);

                const actions = element('div', 'acciones-del-libro');
                actions.classList.add('activity-row-actions');
                if (book.id_actividad) {
                    actions.append(createLink(
                        'Nueva actividad',
                        'plus',
                        `#activity-form?bookId=${book.id_libro}&mode=activity&new=1`,
                        'botn2'
                    ));
                }
                actions.append(createLink(
                    book.id_actividad ? 'Editar actividad' : 'Agregar actividad',
                    book.id_actividad ? 'pencil' : 'plus',
                    `#activity-form?bookId=${book.id_libro}&mode=activity${book.id_actividad ? `&activityId=${book.id_actividad}` : ''}`,
                    'botn2'
                ));
                row.append(actions);
                rows.append(row);
                if (animateRows && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
                    row.animate([
                        { opacity: 0, transform: 'translateY(4px)' },
                        { opacity: 1, transform: 'translateY(0)' }
                    ], { duration: 160, easing: 'ease-out' });
                }
            });

            if (pagination) {
                pagination.hidden = filtered.length <= pageSize;
                if (paginationRange) {
                    paginationRange.textContent = `Mostrando ${filtered.length ? firstIndex + 1 : 0}–${lastIndex} de ${filtered.length} libros`;
                }
                if (previousPage) previousPage.disabled = currentPage === 1;
                if (nextPage) nextPage.disabled = currentPage === totalPages;
                renderPageNumbers(totalPages);
            }

            empty.hidden = filtered.length !== 0;
            if (window.lucide) window.lucide.createIcons({ attrs: { 'aria-hidden': 'true' } });
        };

        search.addEventListener('input', () => { currentPage = 1; render(); });
        filter.addEventListener('change', () => { currentPage = 1; render(); });

        previousPage?.addEventListener('click', () => {
            if (currentPage > 1) { currentPage -= 1; render(true); }
        });
        nextPage?.addEventListener('click', () => {
            const totalPages = Math.ceil(filteredCount / pageSize);
            if (currentPage < totalPages) { currentPage += 1; render(true); }
        });
        pageNumbers?.addEventListener('click', (event) => {
            const button = event.target.closest('button[data-page]');
            if (!button) return;
            currentPage = Number(button.dataset.page);
            render(true);
            pageNumbers.querySelector(`[data-page="${currentPage}"]`)?.focus();
        });

        window.addEventListener('resize', () => {
            const nextPageSize = getPageSize();
            if (nextPageSize !== pageSize) {
                pageSize = nextPageSize;
                currentPage = 1;
                render();
            }
        });

        window.api.catalog.list()
            .then((booksResult) => {
                if (!booksResult.success) throw new Error(booksResult.error);
                books = booksResult.data;
                const activityBooks = books.filter((book) => book.id_actividad);
                app.querySelector('#activity-count').textContent = String(activityBooks.length);
                app.querySelector('#activity-question-count').textContent = String(
                    activityBooks.reduce((total, book) => total + activitySummary(book).itemCount, 0)
                );
                app.querySelector('#books-without-activity-count').textContent = String(
                    books.length - activityBooks.length
                );
                pageSize = getPageSize();
                render();
                if (params.get('saved') === '1') showMessage('Los cambios de la actividad se guardaron correctamente.');
            })
            .catch((error) => {
                showMessage(error.message || 'No se pudieron cargar las actividades.', true);
                empty.hidden = true;
            });
    }

    window.ActivitiesAdminController = { initialize };
})();
