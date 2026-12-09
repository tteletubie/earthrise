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

        const activityId = params.get('activityId') || app.querySelector('[data-select-activity][aria-pressed="true"]')?.dataset.selectActivity;
        app.querySelectorAll('[data-select-activity]').forEach((button) => {
            button.addEventListener('click', () => {
                const selectedActivityId = button.dataset.selectActivity;
                navigate(`${bookRoute('#reading-session')}&activityId=${encodeURIComponent(selectedActivityId)}`);
            });
        });

        const projectActivity = app.querySelector('#projectActivity');
        const openStudentActivity = () => navigate(`${bookRoute('#activity-students')}${activityId ? `&activityId=${encodeURIComponent(activityId)}` : ''}`);
        projectActivity?.addEventListener('click', openStudentActivity);
        projectActivity?.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                openStudentActivity();
            }
        });

        const activityBody = app.querySelector('.actividad-y-gua-docente');
        const questionsColumn = app.querySelector('.preguntas-para-el-grupo');
        questionsColumn?.addEventListener('keydown', (event) => {
            if (!activityBody) return;
            if (event.key === 'PageDown' || event.key === 'ArrowDown') {
                event.preventDefault();
                activityBody.scrollBy({ top: event.key === 'PageDown' ? 320 : 80, behavior: 'smooth' });
            }
            if (event.key === 'PageUp' || event.key === 'ArrowUp') {
                event.preventDefault();
                activityBody.scrollBy({ top: event.key === 'PageUp' ? -320 : -80, behavior: 'smooth' });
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
