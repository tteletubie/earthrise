(function () {
  const app = document.getElementById('app');
  const routes = {
    '#home': {
      template: 'home/home.njk',
      stylesheet: 'views/home/styles.css',
      controller: 'home',
      loadSharedFonts: true
    },
    '#admin': {
      template: 'admin/home/home.njk',
      stylesheet: 'views/home/styles.css',
      controller: 'home',
      loadSharedFonts: true
    },
    '#books-admin': {
      template: 'admin/books_admin/books_admin.html',
      stylesheet: 'views/admin/books_admin/styles.css',
      controller: 'booksAdmin',
      loadSharedFonts: true
    },
    '#activity-form': {
      template: 'admin/activity_form/activity_form.html',
      stylesheet: 'views/admin/activity_form/styles.css',
      controller: 'activityForm',
      loadSharedFonts: true
    },
    '#projection': {
      template: 'projection/projection.html',
      stylesheet: 'views/projection/styles.css',
      controller: 'projection',
      loadSharedFonts: true
    },
    '#reading-session': {
      template: 'reading_session/reading_session.html',
      stylesheet: 'views/reading_session/styles.css',
      controller: 'readingSession',
      loadSharedFonts: true
    },
    '#activity-students': {
      template: 'activity_students/activity_students.html',
      stylesheet: 'views/activity_students/styles.css',
      controller: 'activityStudents',
      loadSharedFonts: true
    },
    '#book': {
      template: 'book_detail/book_detail.njk',
      stylesheet: 'views/book_detail/styles.css',
      controller: 'bookDetail',
      loadSharedFonts: true
    }
  };
  let activeViewStylesheet = null;

  function showLoading() {
    app.textContent = 'Loading...';
  }

  function showError(message) {
    app.textContent = `Error: ${message}`;
  }

  function loadViewStylesheet(stylesheetPath) {
    const stylesheetUrl = stylesheetPath
      ? new URL(stylesheetPath, window.location.href).href
      : null;

    if (activeViewStylesheet?.href === stylesheetUrl) {
      return Promise.resolve();
    }

    activeViewStylesheet?.remove();
    activeViewStylesheet = null;

    if (!stylesheetUrl) {
      return Promise.resolve();
    }

    return new Promise((resolve, reject) => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = stylesheetUrl;
      link.onload = resolve;
      link.onerror = () => reject(new Error(`Stylesheet could not be loaded: ${stylesheetUrl}`));
      document.head.append(link);
      activeViewStylesheet = link;
    });
  }

  function navigate(hash) {
    if (window.location.hash !== hash) {
      window.history.pushState(null, '', hash);
    }
    renderCurrentRoute();
  }

  async function renderCurrentRoute() {
    showLoading();

    let hash = window.location.hash;
    if (!hash) {
      window.history.replaceState(null, '', '#home');
      hash = '#home';
    }

    const [routeKey, query = ''] = hash.split('?');
    const route = routes[routeKey];
    if (!route) {
      showError('Ruta no encontrada.');
      return;
    }

    try {
      await loadViewStylesheet(route.stylesheet);
      if (route.loadSharedFonts) {
        await window.loadFonts();
      }

      const bookId = new URLSearchParams(query).get('bookId');
      const result = await window.api.templates.render(route.template, bookId);
      if (!result || result.success !== true) {
        showError(result && result.error ? result.error : 'The view could not be rendered.');
        return;
      }
      app.innerHTML = result.html;
      if (window.lucide) {
        window.lucide.createIcons();
      }
      if (route.controller === 'home') {
        window.HomeController?.initialize(app, navigate);
      }
      if (route.controller === 'bookDetail') {
        window.BookDetailController?.initialize(app, navigate, new URLSearchParams(query));
      }
      if (route.controller === 'activityForm') {
        window.ActivityFormController?.initialize(app, navigate, new URLSearchParams(query));
      }
      if (route.controller === 'booksAdmin') {
        window.BooksAdminController?.initialize(app, navigate, new URLSearchParams(query));
      }
      if (route.controller === 'projection') {
        window.ProjectionController?.initialize(app, navigate, new URLSearchParams(query));
      }
      if (route.controller === 'readingSession') {
        window.ReadingSessionController?.initialize(app, navigate, new URLSearchParams(query));
      }
      if (route.controller === 'activityStudents') {
        window.ActivityStudentsController?.initialize(app, navigate, new URLSearchParams(query));
      }
    } catch (error) {
      showError(error && error.message ? error.message : 'The view could not be rendered.');
    }
  }

  window.addEventListener('hashchange', renderCurrentRoute);
  renderCurrentRoute();
})();
