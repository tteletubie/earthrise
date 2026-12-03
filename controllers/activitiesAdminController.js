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
        let books = [];

        const showMessage = (text, isError = false) => {
            message.textContent = text;
            message.hidden = !text;
            message.classList.toggle('is-error', isError);
        };

        const render = () => {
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

            rows.replaceChildren();
            filtered.forEach((book, index) => {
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
                actions.append(createLink(
                    book.id_actividad ? 'Editar actividad' : 'Agregar actividad',
                    book.id_actividad ? 'pencil' : 'plus',
                    `#activity-form?bookId=${book.id_libro}&mode=activity`,
                    'botn2'
                ));
                row.append(actions);
                rows.append(row);
            });

            empty.hidden = filtered.length !== 0;
            if (window.lucide) window.lucide.createIcons({ attrs: { 'aria-hidden': 'true' } });
        };

        search.addEventListener('input', render);
        filter.addEventListener('change', render);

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
