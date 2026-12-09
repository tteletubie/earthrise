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
        const pagination = app.querySelector('#book-pagination');
        const paginationRange = app.querySelector('#book-pagination-range');
        const pageNumbers = app.querySelector('#book-page-numbers');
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
            const query = searchInput.value.trim().toLocaleLowerCase();
            const grade = gradeFilter.value;
            const state = stateFilter.value;
            const filtered = books.filter((book) => {
                const searchMatch = `${book.titulo} ${book.autor || ''}`.toLocaleLowerCase().includes(query);
                return searchMatch && (!grade || String(book.id_grado) === grade)
                    && (!state || book.estado === state);
            });

            filteredCount = filtered.length;
            const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
            currentPage = Math.min(currentPage, totalPages);
            const firstIndex = filtered.length ? (currentPage - 1) * pageSize : 0;
            const lastIndex = Math.min(firstIndex + pageSize, filtered.length);
            const visibleBooks = filtered.slice(firstIndex, lastIndex);

            rowsContainer.replaceChildren();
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
                const titleAuthor = element('div', 'ttulo-y-autor');
                titleAuthor.append(element('div', 'etiqueta3', book.titulo));
                titleAuthor.append(element('div', 'descripcin14', book.autor || 'Autor no indicado'));
                identity.append(titleAuthor);
                row.append(identity);
                row.append(element('div', 'descripcin15', book.grado || '—'));
                row.append(element('div', 'descripcin16', book.categoria || '—'));
                const stateWrap = element('div', 'estado-de-publicacin');
                const stateBadge = element('div', book.estado === 'Publicado' ? 'etiqueta16' : 'etiqueta36');
                stateBadge.append(element('span', 'etiqueta5', book.estado));
                stateWrap.append(stateBadge);
                row.append(stateWrap);

                const actions = element('div', 'acciones-del-libro');
                actions.append(actionLink('Editar', 'pencil', `#activity-form?bookId=${book.id_libro}`, 'botn2'));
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

            emptyMessage.hidden = filtered.length !== 0;
            if (window.lucide) window.lucide.createIcons({ attrs: { 'aria-hidden': 'true' } });
        };

        [searchInput, gradeFilter, stateFilter].forEach((control) => {
            control.addEventListener('input', () => { currentPage = 1; render(); });
            control.addEventListener('change', () => { currentPage = 1; render(); });
        });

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
                pageSize = getPageSize();
                render();
            })
            .catch((error) => {
                showMessage(error.message || 'No se pudo cargar el catálogo.', true);
                emptyMessage.hidden = true;
            });
    }

    window.BooksAdminController = { initialize };
})();
