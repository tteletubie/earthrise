(function () {
    let closingProfileDialog = null;

    function closeProfileDialog(app) {
        const profileDialog = app.querySelector(".registro-del-maestro");
        if (!profileDialog) {
            document.body.style.overflow = "";
            return Promise.resolve();
        }
        if (closingProfileDialog) return closingProfileDialog;

        const duration = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 180;
        if (!duration) {
            profileDialog.remove();
            document.body.style.overflow = "";
            return Promise.resolve();
        }

        profileDialog.classList.add("is-closing");
        profileDialog.inert = true;
        closingProfileDialog = new Promise((resolve) => {
            window.setTimeout(() => {
                profileDialog.remove();
                profileDialog.inert = false;
                document.body.style.overflow = "";
                closingProfileDialog = null;
                resolve();
            }, duration);
        });
        return closingProfileDialog;
    }

    function bindRoute(app, navigate, selector, route) {
        app.querySelectorAll(selector).forEach((element) => {
            const activate = () => navigate(route);
            element.addEventListener("click", activate);
            element.addEventListener("keydown", (event) => {
                if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                activate();
                }
            });
        });
    }

    function initialize(app, navigate) {
        bindRoute(app, navigate, ".botn:not(a)", "#book");
        bindRoute(app, navigate, ".icono-maestro:not(.cap-home)", "#admin");
        bindRoute(app, navigate, ".cap-home", "#home");

        const search = app.querySelector("#catalog-search");
        const grade = app.querySelector("#catalog-grade");
        const category = app.querySelector("#catalog-category");
        const cards = [...app.querySelectorAll("[data-book-card]")];
        const count = app.querySelector("#catalog-count");
        const emptyState = app.querySelector("#catalog-empty");
        const grid = app.querySelector(".libros-del-catlogo");
        const pagination = app.querySelector("#catalog-pagination");
        const paginationRange = app.querySelector("#catalog-range");
        const pageNumbers = app.querySelector("#catalog-page-numbers");
        const previousPage = pagination?.querySelector("[data-page-previous]");
        const nextPage = pagination?.querySelector("[data-page-next]");
        const normalize = (value) => value
            .toLocaleLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "");

        let filteredCards = cards;
        let currentPage = 1;
        let pageSize = 1;

        const renderPageNumbers = (totalPages) => {
            if (!pageNumbers) return;

            const maxVisiblePages = window.matchMedia("(max-width: 600px)").matches ? 3 : 5;
            let visiblePages;
            if (totalPages <= maxVisiblePages) {
                visiblePages = Array.from({ length: totalPages }, (_, index) => index + 1);
            } else if (maxVisiblePages === 3) {
                visiblePages = [...new Set([1, currentPage, totalPages])].sort((a, b) => a - b);
            } else {
                visiblePages = [...new Set([
                    1,
                    currentPage - 1,
                    currentPage,
                    currentPage + 1,
                    totalPages,
                ])].filter((page) => page >= 1 && page <= totalPages).sort((a, b) => a - b);
            }

            const controls = [];
            let previous = 0;
            visiblePages.forEach((page) => {
                if (page - previous > 1) {
                    const ellipsis = document.createElement("span");
                    ellipsis.className = "catalog-page-ellipsis";
                    ellipsis.textContent = "…";
                    ellipsis.setAttribute("aria-hidden", "true");
                    controls.push(ellipsis);
                }

                const button = document.createElement("button");
                button.type = "button";
                button.className = page === currentPage ? "botn6 etiqueta5" : "botn7 etiqueta5";
                button.dataset.page = String(page);
                button.textContent = String(page);
                button.setAttribute("aria-label", `Página ${page}`);
                if (page === currentPage) button.setAttribute("aria-current", "page");
                controls.push(button);
                previous = page;
            });
            pageNumbers.replaceChildren(...controls);
        };

        const renderPage = (animateCards = false) => {
            const totalPages = Math.max(1, Math.ceil(filteredCards.length / pageSize));
            currentPage = Math.min(currentPage, totalPages);
            const firstIndex = filteredCards.length ? (currentPage - 1) * pageSize : 0;
            const lastIndex = Math.min(firstIndex + pageSize, filteredCards.length);
            const visibleCards = new Set(filteredCards.slice(firstIndex, lastIndex));

            cards.forEach((card) => {
                card.hidden = !visibleCards.has(card);
                if (animateCards && !card.hidden && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
                    card.animate(
                        [
                            { opacity: 0, transform: "translateY(4px)" },
                            { opacity: 1, transform: "translateY(0)" },
                        ],
                        { duration: 160, easing: "ease-out" },
                    );
                }
            });

            if (pagination) {
                pagination.hidden = filteredCards.length <= pageSize;
                if (paginationRange) {
                    paginationRange.textContent = `Mostrando ${filteredCards.length ? firstIndex + 1 : 0}–${lastIndex} de ${filteredCards.length} libros`;
                }
                if (previousPage) previousPage.disabled = currentPage === 1;
                if (nextPage) nextPage.disabled = currentPage === totalPages;
                renderPageNumbers(totalPages);
            }
        };

        const updatePageSize = () => {
            if (!grid?.isConnected) return;
            const columns = getComputedStyle(grid).gridTemplateColumns.trim().split(/\s+/).filter(Boolean).length;
            const nextPageSize = Math.max(columns, 1);
            if (nextPageSize === pageSize) return;
            pageSize = nextPageSize;
            currentPage = 1;
            renderPage();
        };

        const filterCatalog = () => {
            const query = normalize(search?.value.trim() || "");
            filteredCards = cards.filter((card) => {
                const matchesText = normalize(`${card.dataset.title} ${card.dataset.author}`).includes(query);
                const matchesGrade = !grade?.value || card.dataset.grade === grade.value;
                const matchesCategory = !category?.value || card.dataset.category === category.value;
                return matchesText && matchesGrade && matchesCategory;
            });
            currentPage = 1;

            if (count) {
                count.textContent = `${filteredCards.length} ${filteredCards.length === 1 ? "libro disponible" : "libros disponibles"}`;
            }
            if (emptyState) {
                emptyState.hidden = filteredCards.length > 0;
                emptyState.textContent = cards.length
                    ? "No hay libros que coincidan con los filtros."
                    : "Todavía no hay libros publicados.";
            }
            renderPage();
        };

        previousPage?.addEventListener("click", () => {
            if (currentPage > 1) {
                currentPage -= 1;
                renderPage(true);
            }
        });
        nextPage?.addEventListener("click", () => {
            const totalPages = Math.ceil(filteredCards.length / pageSize);
            if (currentPage < totalPages) {
                currentPage += 1;
                renderPage(true);
            }
        });
        pageNumbers?.addEventListener("click", (event) => {
            const button = event.target.closest("button[data-page]");
            if (!button) return;
            currentPage = Number(button.dataset.page);
            renderPage(true);
            pageNumbers.querySelector(`[data-page="${currentPage}"]`)?.focus();
        });

        search?.addEventListener("input", filterCatalog);
        grade?.addEventListener("change", filterCatalog);
        category?.addEventListener("change", filterCatalog);
        filterCatalog();
        updatePageSize();
        if (grid && pagination) {
            const resizeHandler = () => {
                if (!grid.isConnected) {
                    window.removeEventListener("resize", resizeHandler);
                    return;
                }
                updatePageSize();
            };
            window.addEventListener("resize", resizeHandler);
        }

        app.querySelectorAll("[data-route]").forEach((element) => {
            element.addEventListener("click", () => navigate(element.dataset.route));
        });

        const profileDialog = app.querySelector(".registro-del-maestro");
        profileDialog?.querySelector(".cancelar")?.addEventListener("click", () => {
            closeProfileDialog(app);
        });
        profileDialog?.addEventListener("click", (event) => {
            if (event.target === profileDialog) {
            closeProfileDialog(app);
            }
        });

        const saveProfileButton = profileDialog?.querySelector(
            ".guardar-y-continuar",
        );
        saveProfileButton?.addEventListener("click", async () => {
            const nombre = profileDialog
            .querySelector('[name="nombre"]')
            ?.value.trim();
            const apellido = profileDialog
            .querySelector('[name="apellido"]')
            ?.value.trim();
            const idGrado = Number(
            profileDialog.querySelector('[name="grado"]')?.value,
            );

            if (!nombre || !apellido || !idGrado) {
            return;
            }

            saveProfileButton.disabled = true;
            const activeResult = await window.api.usuario.getActive();
            const payload = {
            nombre,
            apellido_paterno: apellido,
            id_grado: idGrado,
            };

            if (activeResult.success && activeResult.data?.id_usuario) {
            payload.id_usuario = activeResult.data.id_usuario;
            }

            const result = await window.api.usuario.create(payload);
            saveProfileButton.disabled = false;

            if (!result.success) {
            console.error(result.error);
            return;
            }

            await closeProfileDialog(app);
            navigate("#home");
        });

        const escapeHandler = (event) => {
            if (event.key === "Escape") {
            closeProfileDialog(app);
            }
        };
        if (window.homeEscapeHandler) {
            document.removeEventListener("keydown", window.homeEscapeHandler);
        }
        window.homeEscapeHandler = escapeHandler;
        document.addEventListener("keydown", escapeHandler);
    }

    window.HomeController = { initialize };
})();
