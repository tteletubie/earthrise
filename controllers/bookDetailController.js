(function () {
  function initialize(app, navigate, params) {
    const bookId = params.get('bookId');
    const bookRoute = (route) => `${route}?bookId=${encodeURIComponent(bookId)}`;
    const backToCatalog = app.querySelector('#volverAlCatlogo');
    backToCatalog?.addEventListener('click', () => navigate('#home'));

    const readBook = app.querySelector('#bookRead');
    readBook?.addEventListener('click', () => navigate(bookRoute('#projection')));
    readBook?.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        navigate(bookRoute('#projection'));
      }
    });

    const projectForGroup = app.querySelector('#proyectarGrupo');
    projectForGroup?.addEventListener('click', () => {
      navigate(bookRoute('#projection'));
    });

    const activityForGroup = app.querySelector('#activitySession');
    activityForGroup?.addEventListener('click', () => {
      navigate(bookRoute('#reading-session'));
    });
  }

  window.BookDetailController = { initialize };
})();
