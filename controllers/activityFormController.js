(() => {
    function initialize(app, navigate) {
        const cancelActivityButton = app.querySelector('#cancelar-actividad');
        const returnToBooksAdmin = () => navigate('#books-admin');

        cancelActivityButton?.addEventListener('click', returnToBooksAdmin);
        cancelActivityButton?.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                returnToBooksAdmin();
            }
        });
    }

    window.ActivityFormController = { initialize };
})();
