(() => {
    function initialize(app, navigate) {
        app.querySelector('#salirProyeccion')?.addEventListener('click', () => {
            navigate('#book');
        });

        app.querySelector('#readingSession')?.addEventListener('click', () => {
            navigate('#reading-session');
        });
    }

    window.ProjectionController = { initialize };
})();
