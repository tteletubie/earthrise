(() => {
    function initialize(app, navigate, params) {
        const bookRoute = (route) => `${route}?bookId=${encodeURIComponent(params.get('bookId'))}`;
        const returnToBook = () => navigate(bookRoute('#book'));

        app.querySelector('#backToBook')?.addEventListener('click', returnToBook);
        const finishActivity = app.querySelector('#finishActivity');
        finishActivity?.addEventListener('click', returnToBook);
        finishActivity?.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                returnToBook();
            }
        });

        const projectActivity = app.querySelector('#projectActivity');
        const openStudentActivity = () => navigate(bookRoute('#activity-students'));
        projectActivity?.addEventListener('click', openStudentActivity);
        projectActivity?.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                openStudentActivity();
            }
        });

        app.querySelectorAll('[data-reading-toggle]').forEach((button) => {
            const toggleAnswer = () => {
                const index = button.dataset.readingToggle;
                const question = app.querySelector(`[data-reading-question="${index}"]`);
                const answer = question?.querySelector('[data-reading-answer]');
                if (!answer) return;

                answer.hidden = !answer.hidden;
                app.querySelectorAll(`[data-reading-toggle="${index}"]`).forEach((toggle) => {
                    toggle.setAttribute('aria-expanded', String(!answer.hidden));
                    toggle.textContent = answer.hidden ? 'Mostrar respuesta' : 'Ocultar respuesta';
                });
            };
            button.addEventListener('click', toggleAnswer);
        });
    }

    window.ReadingSessionController = { initialize };
})();
