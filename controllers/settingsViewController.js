(function () {
    function initialize(app, navigate) {
        const dialog = app.querySelector("#settings-dialog");
        const form = dialog?.querySelector("[data-settings-form]");
        const openButton = app.querySelector("[data-settings-open]");
        if (!dialog || !form || !openButton) return;

        const errorMessage = dialog.querySelector("[data-settings-error]");
        const saveActions = form.querySelector("[data-settings-save-actions]");
        const saveButton = saveActions.querySelector(".settings-save");
        const tabs = [...dialog.querySelectorAll("[data-settings-tab]")];
        const panels = [...dialog.querySelectorAll("[data-settings-panel]")];
        const backupStatus = dialog.querySelector("[data-backup-status]");
        const resetStatus = dialog.querySelector("[data-reset-status]");
        let previousFocus = null;
        let closeTimer = null;

        const closeDialog = () => {
            if (dialog.hidden || closeTimer !== null) return;
            const duration = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 180;
            if (!duration) {
                finishClosing();
                return;
            }
            dialog.classList.add("is-closing");
            dialog.inert = true;
            closeTimer = window.setTimeout(finishClosing, duration);
        };

        function finishClosing() {
            if (closeTimer !== null) {
                window.clearTimeout(closeTimer);
                closeTimer = null;
            }
            dialog.hidden = true;
            dialog.inert = false;
            dialog.classList.remove("is-closing");
            document.body.style.overflow = "";
            previousFocus?.focus();
            previousFocus = null;
        }

        openButton.addEventListener("click", () => {
            if (closeTimer !== null) finishClosing();
            dialog.classList.remove("is-closing");
            dialog.inert = false;
            previousFocus = document.activeElement;
            dialog.hidden = false;
            document.body.style.overflow = "hidden";
            selectTab("profile");
            form.querySelector('[name="nombre"]')?.focus();
        });

        function selectTab(name, focus = false) {
            tabs.forEach((tab) => {
                const selected = tab.dataset.settingsTab === name;
                tab.setAttribute("aria-selected", String(selected));
                tab.tabIndex = selected ? 0 : -1;
                if (selected && focus) tab.focus();
            });
            panels.forEach((panel) => {
                panel.hidden = panel.dataset.settingsPanel !== name;
            });
            saveActions.hidden = name === "backup" || name === "system";
            errorMessage.hidden = true;
        }

        tabs.forEach((tab, index) => {
            tab.addEventListener("click", () => selectTab(tab.dataset.settingsTab));
            tab.addEventListener("keydown", (event) => {
                let nextIndex;
                if (event.key === "ArrowDown" || event.key === "ArrowRight") {
                    nextIndex = (index + 1) % tabs.length;
                } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
                    nextIndex = (index - 1 + tabs.length) % tabs.length;
                } else if (event.key === "Home") {
                    nextIndex = 0;
                } else if (event.key === "End") {
                    nextIndex = tabs.length - 1;
                } else {
                    return;
                }
                event.preventDefault();
                selectTab(tabs[nextIndex].dataset.settingsTab, true);
            });
        });

        dialog.querySelectorAll("[data-settings-close]").forEach((button) => {
            button.addEventListener("click", closeDialog);
        });

        dialog.addEventListener("click", (event) => {
            if (event.target === dialog) closeDialog();
        });

        form.addEventListener("submit", async (event) => {
            event.preventDefault();
            errorMessage.hidden = true;
            const formData = new FormData(form);
            saveButton.disabled = true;

            try {
                const result = await window.api.settings.update({
                    nombre: formData.get("nombre"),
                    apellido: formData.get("apellido"),
                    grado: formData.get("grado"),
                    nombreEscuela: formData.get("nombreEscuela"),
                    fraseEscuela: formData.get("fraseEscuela")
                });

                if (!result.success) {
                    errorMessage.textContent = result.error || "No se pudieron guardar los cambios.";
                    errorMessage.hidden = false;
                    return;
                }

                closeDialog();
                const duration = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 180;
                window.setTimeout(() => navigate(window.location.hash || "#home"), duration);
            } catch (error) {
                console.error(error);
                errorMessage.textContent = "Ocurrió un error al guardar. Inténtalo de nuevo.";
                errorMessage.hidden = false;
            } finally {
                saveButton.disabled = false;
            }
        });

        dialog.querySelector("[data-backup-export]")?.addEventListener("click", async (event) => {
            const button = event.currentTarget;
            backupStatus.hidden = true;
            button.disabled = true;
            try {
                const result = await window.api.backup.export();
                if (result.cancelled) return;
                if (!result.success) throw new Error(result.error);
                backupStatus.classList.remove("settings-status-error");
                const bookLabel = result.data.bookCount === 1 ? "libro" : "libros";
                backupStatus.textContent =
                    `Respaldo creado: ${result.data.fileName} · ${result.data.bookCount} ${bookLabel}.`;
                backupStatus.hidden = false;
            } catch (error) {
                console.error(error);
                backupStatus.textContent = error.message || "No se pudo crear el respaldo.";
                backupStatus.hidden = false;
                backupStatus.classList.add("settings-status-error");
            } finally {
                button.disabled = false;
            }
        });

        dialog.querySelector("[data-backup-import]")?.addEventListener("click", async (event) => {
            const button = event.currentTarget;
            backupStatus.hidden = true;
            button.disabled = true;
            try {
                const result = await window.api.backup.import();
                if (result.cancelled) return;
                if (!result.success) throw new Error(result.error);
                backupStatus.classList.remove("settings-status-error");
                const bookLabel = result.data.bookCount === 1 ? "libro" : "libros";
                const activityLabel = result.data.activityCount === 1 ? "actividad" : "actividades";
                backupStatus.textContent =
                    `Biblioteca restaurada: ${result.data.bookCount} ${bookLabel} y ${result.data.activityCount} ${activityLabel}.`;
                backupStatus.hidden = false;
                window.setTimeout(() => {
                    closeDialog();
                    const duration = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 180;
                    window.setTimeout(() => navigate(window.location.hash || "#home"), duration);
                }, 1800);
            } catch (error) {
                console.error(error);
                backupStatus.textContent = error.message || "No se pudo importar el respaldo.";
                backupStatus.hidden = false;
                backupStatus.classList.add("settings-status-error");
            } finally {
                button.disabled = false;
            }
        });

        dialog.querySelector("[data-factory-reset]")?.addEventListener("click", async (event) => {
            const button = event.currentTarget;
            resetStatus.hidden = true;
            button.disabled = true;
            try {
                const result = await window.api.app.factoryReset();
                if (result.cancelled) {
                    button.disabled = false;
                    return;
                }
                if (!result.success) throw new Error(result.error);
                resetStatus.classList.remove("settings-status-error");
                resetStatus.textContent = "Datos borrados. La aplicación se está reiniciando.";
                resetStatus.hidden = false;
            } catch (error) {
                console.error(error);
                resetStatus.textContent = error.message || "No se pudieron borrar los datos.";
                resetStatus.hidden = false;
                resetStatus.classList.add("settings-status-error");
                button.disabled = false;
            }
        });

        const escapeHandler = (event) => {
            if (event.key === "Escape" && !dialog.hidden) {
                closeDialog();
            }
            if (event.key === "Tab" && !dialog.hidden) {
                const focusable = [...dialog.querySelectorAll(
                    'button:not(:disabled), input:not(:disabled), select:not(:disabled)',
                )].filter((element) => !element.closest("[hidden]"));
                const first = focusable[0];
                const last = focusable[focusable.length - 1];
                if (event.shiftKey && document.activeElement === first) {
                    event.preventDefault();
                    last?.focus();
                } else if (!event.shiftKey && document.activeElement === last) {
                    event.preventDefault();
                    first?.focus();
                }
            }
        };

        if (window.settingsEscapeHandler) {
            document.removeEventListener("keydown", window.settingsEscapeHandler);
        }
        window.settingsEscapeHandler = escapeHandler;
        document.addEventListener("keydown", escapeHandler);
    }

    window.SettingsViewController = { initialize };
})();
