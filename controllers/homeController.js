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
        const normalize = (value) => value
            .toLocaleLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "");
        const filterCatalog = () => {
            const query = normalize(search?.value.trim() || "");
            const visible = cards.filter((card) => {
                const matchesText = normalize(`${card.dataset.title} ${card.dataset.author}`).includes(query);
                const matchesGrade = !grade?.value || card.dataset.grade === grade.value;
                const matchesCategory = !category?.value || card.dataset.category === category.value;
                const matches = matchesText && matchesGrade && matchesCategory;
                card.hidden = !matches;
                return matches;
            }).length;

            if (count) {
                count.textContent = `${visible} ${visible === 1 ? "libro disponible" : "libros disponibles"}`;
            }
            if (emptyState) {
                emptyState.hidden = visible > 0;
                emptyState.textContent = cards.length
                    ? "No hay libros que coincidan con los filtros."
                    : "Todavía no hay libros publicados.";
            }
        };
        search?.addEventListener("input", filterCatalog);
        grade?.addEventListener("change", filterCatalog);
        category?.addEventListener("change", filterCatalog);
        filterCatalog();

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
