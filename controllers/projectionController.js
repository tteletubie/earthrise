(() => {
    function initialize(app, navigate, params) {
        const bookRoute = (route) => `${route}?bookId=${encodeURIComponent(params.get('bookId'))}`;
        app.querySelector('#salirProyeccion')?.addEventListener('click', () => {
            navigate(bookRoute('#book'));
        });

        const readingSession = app.querySelector('#readingSession');
        const openActivity = () => navigate(bookRoute('#reading-session'));
        readingSession?.addEventListener('click', openActivity);
        readingSession?.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                openActivity();
            }
        });
    }

    window.ProjectionController = { initialize };
})();
