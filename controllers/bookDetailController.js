(function () {
  function initialize(app, navigate) {
    const backToCatalog = app.querySelector('#volverAlCatlogo');
    backToCatalog?.addEventListener('click', () => navigate('#home'));

    const projectForGroup = app.querySelector('#proyectarGrupo');
    projectForGroup?.addEventListener('click', () => {
      navigate('#projection');
    });

    const activityForGroup = app.querySelector('#activitySession');
    activityForGroup?.addEventListener('click', () => {
      navigate('#activity-students');
    });
  }

  window.BookDetailController = { initialize };
})();
