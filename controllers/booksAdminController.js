(() => {
    function element(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text != null) node.textContent = text;
        return node;
    }

    function actionLink(text, iconName, href, className) {
        const link = element('a', className);
        link.href = href;
        if (iconName) {
            const icon = element('i', 'log-out-icon');
            icon.dataset.lucide = iconName;
            icon.setAttribute('aria-hidden', 'true');
            link.append(icon);
        }
        link.append(element('span', 'etiqueta5', text));
        return link;
    }

    function initialize(app, navigate, params = new URLSearchParams()) {
        const rowsContainer = app.querySelector('#book-rows');
        const searchInput = app.querySelector('#book-search');
        const gradeFilter = app.querySelector('#grade-filter');
        const stateFilter = app.querySelector('#state-filter');
        const emptyMessage = app.querySelector('#catalog-empty');
        const message = app.querySelector('#catalog-message');
        let books = [];

        const showMessage = (text, isError = false) => {
            message.textContent = text;
            message.hidden = !text;
            message.classList.toggle('is-error', isError);
        };

        const render = () => {
            const query = searchInput.value.trim().toLocaleLowerCase();
            const grade = gradeFilter.value;
            const state = stateFilter.value;
            const filtered = books.filter((book) => {
                const searchMatch = `${book.titulo} ${book.autor || ''}`.toLocaleLowerCase().includes(query);
                return searchMatch && (!grade || String(book.id_grado) === grade)
                    && (!state || book.estado === state);
            });

            rowsContainer.replaceChildren();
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
                const titleAuthor = element('div', 'ttulo-y-autor');
                titleAuthor.append(element('div', 'etiqueta3', book.titulo));
                titleAuthor.append(element('div', 'descripcin14', book.autor || 'Autor no indicado'));
                identity.append(titleAuthor);
                row.append(identity);
                row.append(element('div', 'descripcin15', book.grado || '—'));
                row.append(element('div', 'descripcin16', book.categoria || '—'));
                row.append(element('div', 'descripcin17',
                    book.id_actividad ? `${book.cantidad_preguntas} preguntas` : 'Sin actividad'));

                const stateWrap = element('div', 'estado-de-publicacin');
                const stateBadge = element('div', book.estado === 'Publicado' ? 'etiqueta16' : 'etiqueta36');
                stateBadge.append(element('span', 'etiqueta5', book.estado));
                stateWrap.append(stateBadge);
                row.append(stateWrap);

                const actions = element('div', 'acciones-del-libro');
                actions.append(actionLink('Editar', 'pencil', `#activity-form?bookId=${book.id_libro}`, 'botn2'));
                actions.append(actionLink('Actividad', 'list-checks',
                    `#activity-form?bookId=${book.id_libro}&focus=activity`, 'botn3'));
                const deleteButton = element('button', 'catalog-delete');
                deleteButton.type = 'button';
                deleteButton.setAttribute('aria-label', `Eliminar ${book.titulo}`);
                const trash = element('i', 'trash-2-icon');
                trash.dataset.lucide = 'trash-2';
                trash.setAttribute('aria-hidden', 'true');
                deleteButton.append(trash);
                deleteButton.addEventListener('click', async () => {
                    if (!window.confirm(`¿Eliminar “${book.titulo}” y su actividad asociada?`)) return;
                    deleteButton.disabled = true;
                    try {
                        const result = await window.api.catalog.delete(book.id_libro);
                        if (!result.success) throw new Error(result.error);
                    } catch (error) {
                        deleteButton.disabled = false;
                        showMessage(error.message || 'No se pudo eliminar el libro.', true);
                        return;
                    }
                    books = books.filter((item) => item.id_libro !== book.id_libro);
                    render();
                    showMessage('Libro eliminado.');
                });
                actions.append(deleteButton);
                row.append(actions);
                rowsContainer.append(row);
            });

            emptyMessage.hidden = filtered.length !== 0;
            if (window.lucide) window.lucide.createIcons({ attrs: { 'aria-hidden': 'true' } });
        };

        [searchInput, gradeFilter, stateFilter].forEach((control) => {
            control.addEventListener('input', render);
            control.addEventListener('change', render);
        });

        const saved = params.get('saved');
        if (saved === '1') showMessage('Los cambios se guardaron correctamente.');

        Promise.all([window.api.catalog.list(), window.api.catalog.getOptions()])
            .then(([booksResult, optionsResult]) => {
                if (!booksResult.success) throw new Error(booksResult.error);
                if (!optionsResult.success) throw new Error(optionsResult.error);
                books = booksResult.data;
                optionsResult.data.grades.forEach((grade) => {
                    const option = element('option', null, grade.nombre);
                    option.value = grade.id;
                    gradeFilter.append(option);
                });
                app.querySelector('#book-count').textContent = String(books.length);
                app.querySelector('#published-count').textContent = String(
                    books.filter((book) => book.estado === 'Publicado').length
                );
                app.querySelector('#draft-count').textContent = String(
                    books.filter((book) => book.estado === 'Borrador').length
                );
                render();
            })
            .catch((error) => {
                showMessage(error.message || 'No se pudo cargar el catálogo.', true);
                emptyMessage.hidden = true;
            });
    }

    window.BooksAdminController = { initialize };
})();
