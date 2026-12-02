(() => {
    function initialize(app, navigate) {
        app.querySelector('#detailView')?.addEventListener('click', () => {
            navigate('#projection');
        });
    }

    window.ActivityStudentsController = { initialize };
})();
