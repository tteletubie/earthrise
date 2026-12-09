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
      template: 'admin/books_admin/books_admin.njk',
      stylesheet: 'views/admin/books_admin/styles.css',
      controller: 'booksAdmin',
      loadSharedFonts: true
    },
    '#books-admin': {
      template: 'admin/books_admin/books_admin.njk',
      stylesheet: 'views/admin/books_admin/styles.css',
      controller: 'booksAdmin',
      loadSharedFonts: true
    },
    '#activities-admin': {
      template: 'admin/activities_admin/activities_admin.njk',
      stylesheet: 'views/admin/books_admin/styles.css',
      controller: 'activitiesAdmin',
      loadSharedFonts: true
    },
    '#activity-form': {
      template: 'admin/activity_form/activity_form.html',
      stylesheet: 'views/admin/activity_form/styles.css',
      controller: 'activityForm',
      loadSharedFonts: true
    },
    '#projection': {
      template: 'projection/projection.njk',
      stylesheet: 'views/projection/styles.css',
      controller: 'projection',
      loadSharedFonts: true
    },
    '#reader': {
      template: 'reader/reader.njk',
      stylesheet: 'views/reader/styles.css',
      controller: 'reader',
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
  let latestStylesheetRequest = 0;
  let preparedViewStylesheet = null;
  let latestRender = 0;

  function showLoading() {
    app.setAttribute('aria-busy', 'true');
    if (!app.hasChildNodes()) {
      app.textContent = 'Cargando...';
    }
  }

  function showError(message) {
    app.querySelector('.spa-route-error')?.remove();
    const error = document.createElement('div');
    error.className = 'spa-route-error';
    error.setAttribute('role', 'alert');
    error.textContent = `Error: ${message}`;
    app.prepend(error);
  }

  function syncAttributes(target, source) {
    [...target.attributes].forEach((attribute) => target.removeAttribute(attribute.name));
    [...source.attributes].forEach((attribute) => target.setAttribute(attribute.name, attribute.value));
  }

  function replaceView(html) {
    const template = document.createElement('template');
    template.innerHTML = html;
    const nextLayout = template.content.querySelector('.app-layout');
    const currentLayout = app.querySelector('.app-layout');

    if (!currentLayout || !nextLayout
      || currentLayout.classList.contains('projection-layout')
      || nextLayout.classList.contains('projection-layout')) {
      app.innerHTML = html;
      return;
    }

    const currentSidebar = currentLayout.querySelector('.navegacin-lateral');
    const nextSidebar = nextLayout.querySelector('.navegacin-lateral');
    const currentMain = currentLayout.querySelector('.rea-de-trabajo');
    const nextMain = nextLayout.querySelector('.rea-de-trabajo');
    const currentNavbar = currentMain?.querySelector('.barra-superior');
    const nextNavbar = nextMain?.querySelector('.barra-superior');
    if (!currentSidebar || !nextSidebar || !currentMain || !nextMain || !currentNavbar || !nextNavbar) {
      app.innerHTML = html;
      return;
    }

    currentLayout.className = nextLayout.className;
    syncAttributes(currentSidebar, nextSidebar);
    currentSidebar.replaceChildren(...[...nextSidebar.childNodes].map((node) => node.cloneNode(true)));
    syncAttributes(currentNavbar, nextNavbar);
    currentNavbar.replaceChildren(...[...nextNavbar.childNodes].map((node) => node.cloneNode(true)));
    syncAttributes(currentMain, nextMain);
    const nextContent = [...nextMain.childNodes]
      .filter((node) => node !== nextNavbar)
      .map((node) => node.cloneNode(true));
    currentMain.replaceChildren(currentNavbar, ...nextContent);
  }

  function initializeAdminNavigation(navigate) {
    const homeLink = app.querySelector('[data-home-link]');
    homeLink?.addEventListener('click', (event) => {
      event.preventDefault();
      navigate('#home');
    });

    const toggle = app.querySelector('[data-admin-nav-toggle]');
    const panel = app.querySelector('#admin-navigation-links');
    if (!toggle || !panel) return;

    toggle.addEventListener('click', () => {
      const expanded = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', String(!expanded));
      panel.hidden = expanded;
    });
  }

  function loadViewStylesheet(stylesheetPath, requestId) {
    const stylesheetUrl = stylesheetPath
      ? new URL(stylesheetPath, window.location.href).href
      : null;

    if (activeViewStylesheet?.href === stylesheetUrl) {
      return Promise.resolve({ stylesheetUrl, link: null, requestId });
    }

    return new Promise((resolve, reject) => {
      if (!stylesheetUrl) {
        resolve({ stylesheetUrl, link: null, requestId });
        return;
      }

      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.media = 'not all';
      link.href = stylesheetUrl;
      link.onload = () => {
        if (requestId !== latestStylesheetRequest) {
          link.remove();
          resolve({ stylesheetUrl, link: null, requestId });
          return;
        }
        preparedViewStylesheet = link;
        resolve({ stylesheetUrl, link, requestId });
      };
      link.onerror = () => {
        link.remove();
        reject(new Error(`Stylesheet could not be loaded: ${stylesheetUrl}`));
      };
      document.head.append(link);
    });
  }

  function activateViewStylesheet(stylesheetRequest) {
    if (stylesheetRequest.requestId !== latestStylesheetRequest) return;

    if (stylesheetRequest.stylesheetUrl === null) {
      activeViewStylesheet?.remove();
      activeViewStylesheet = null;
      return;
    }

    if (!stylesheetRequest.link) return;

    const previousStylesheet = activeViewStylesheet;
    stylesheetRequest.link.media = 'all';
    activeViewStylesheet = stylesheetRequest.link;
    preparedViewStylesheet = null;
    previousStylesheet?.remove();
  }

  function discardViewStylesheet(stylesheetRequest) {
    if (!stylesheetRequest?.link || stylesheetRequest.link === activeViewStylesheet) return;
    stylesheetRequest.link.remove();
    if (preparedViewStylesheet === stylesheetRequest.link) {
      preparedViewStylesheet = null;
    }
  }

  function navigate(hash) {
    if (window.location.hash !== hash) {
      window.history.pushState(null, '', hash);
    }
    renderCurrentRoute();
  }

  async function renderCurrentRoute() {
    const renderId = ++latestRender;
    const stylesheetRequestId = ++latestStylesheetRequest;
    preparedViewStylesheet?.remove();
    preparedViewStylesheet = null;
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
      app.removeAttribute('aria-busy');
      return;
    }

    let stylesheetRequest;
    try {
      stylesheetRequest = await loadViewStylesheet(route.stylesheet, stylesheetRequestId);
      if (renderId !== latestRender) return;
      if (route.loadSharedFonts) {
        await window.loadFonts();
        if (renderId !== latestRender) return;
      }

      const bookId = new URLSearchParams(query).get('bookId');
      const mode = new URLSearchParams(query).get('mode');
      const activityId = new URLSearchParams(query).get('activityId');
      const result = await window.api.templates.render(route.template, bookId, mode, activityId);
      if (renderId !== latestRender) return;
      if (!result || result.success !== true) {
        discardViewStylesheet(stylesheetRequest);
        showError(result && result.error ? result.error : 'The view could not be rendered.');
        return;
      }
      app.querySelector('.spa-route-error')?.remove();
      activateViewStylesheet(stylesheetRequest);
      replaceView(result.html);
      app.removeAttribute('aria-busy');
      if (window.lucide) {
        window.lucide.createIcons();
      }
      initializeAdminNavigation(navigate);
      window.SettingsViewController?.initialize(app, navigate);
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
      if (route.controller === 'activitiesAdmin') {
        window.ActivitiesAdminController?.initialize(app, navigate, new URLSearchParams(query));
      }
      if (route.controller === 'projection') {
        window.ProjectionController?.initialize(app, navigate, new URLSearchParams(query));
      }
      if (route.controller === 'reader') {
        window.ReaderController?.initialize(app, navigate, new URLSearchParams(query));
      }
      if (route.controller === 'readingSession') {
        window.ReadingSessionController?.initialize(app, navigate, new URLSearchParams(query));
      }
      if (route.controller === 'activityStudents') {
        window.ActivityStudentsController?.initialize(app, navigate, new URLSearchParams(query));
      }
    } catch (error) {
      if (renderId === latestRender) {
        discardViewStylesheet(stylesheetRequest);
        showError(error && error.message ? error.message : 'The view could not be rendered.');
      }
    } finally {
      if (renderId === latestRender) {
        app.removeAttribute('aria-busy');
      }
    }
  }

  window.addEventListener('hashchange', renderCurrentRoute);
  renderCurrentRoute();
})();
