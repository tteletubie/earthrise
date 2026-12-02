(() => {
    function initialize(app, navigate) {
        const returnToBook = () => navigate('#book');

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
        const openStudentActivity = () => navigate('#activity-students');
        projectActivity?.addEventListener('click', openStudentActivity);
        projectActivity?.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                openStudentActivity();
            }
        });
    }

    window.ReadingSessionController = { initialize };
})();
