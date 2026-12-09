(() => {
    const questionLabels = {
        recordar: 'Recordar',
        comprender: 'Comprender',
        conectar: 'Conectar'
    };
    const activityFormats = {
        conversacion: {
            description: 'Preguntas para conversar y respuestas orientativas para el maestro.',
            prompt: 'Pregunta para el grupo',
            answer: 'Respuesta de apoyo',
            help: 'El maestro decide cuándo mostrar las respuestas. Las respuestas son orientativas.'
        },
        prediccion: {
            description: 'Antes de leer, el grupo predice qué puede ocurrir y luego compara con la historia.',
            prompt: '¿Qué crees que pasará?',
            answer: '¿Qué ocurrió en la historia?'
        },
        pausa: {
            description: 'Detén la lectura en un momento clave e invita al grupo a pensar qué haría.',
            prompt: '¿Qué harías tú? ¿Qué podría hacer el personaje?',
            answer: 'Pista o continuación posible'
        },
        'busca-pista': {
            description: 'El grupo encuentra una frase o detalle del texto que respalde su respuesta.',
            prompt: '¿Qué pista del texto responde la pregunta?',
            answer: 'Respuesta de apoyo'
        },
        perspectivas: {
            description: 'Compara cómo ven una misma situación dos personajes.',
            prompt: '¿Cómo ve esta situación el primer personaje? ¿Y el segundo?',
            answer: 'Otra perspectiva posible'
        },
        'final-alternativo': {
            description: 'El grupo imagina otro desenlace y explica qué tendría que cambiar.',
            prompt: '¿Cómo cambiarías el final?',
            answer: 'Una posibilidad para conversar'
        },
        'ticket-salida': {
            description: 'Cierra la lectura con una reflexión breve de cada estudiante.',
            prompt: 'Completa la idea o pregunta de salida',
            answer: 'Ejemplo de respuesta'
        }
    };
    const pairFormats = new Set(['vocabulario', 'memorama']);
    const contentLabels = {
        'ordena-historia': { left: 'Momento de la historia', right: '', add: 'Agregar escena', item: 'Escena' },
        vocabulario: { left: 'Palabra', right: 'Significado', add: 'Agregar pareja', item: 'Pareja' },
        memorama: { left: 'Primera tarjeta', right: 'Tarjeta que hace pareja', add: 'Agregar pareja', item: 'Pareja' }
    };

    function showMessage(app, text) {
        const message = app.querySelector('#editor-message');
        message.textContent = text;
        message.hidden = !text;
        if (text) message.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    function setField(form, name, value) {
        const field = form.elements.namedItem(name);
        if (field) field.value = value == null ? '' : String(value);
    }

    function assetName(url) {
        return url.split('/').pop().split('?')[0];
    }

    function addQuestion(app, question = {}) {
        const list = app.querySelector('#question-list');
        if (list.children.length >= 20) {
            showMessage(app, 'Una actividad puede tener como máximo 20 preguntas.');
            return;
        }

        const index = list.children.length + 1;
        const card = document.createElement('article');
        card.className = 'editor-de-pregunta';

        const header = document.createElement('div');
        header.className = 'identificacin-y-eliminacin';
        const title = document.createElement('span');
        title.className = 'etiqueta5 question-number';
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'eliminar-actividad remove-question';
        remove.textContent = 'Eliminar';
        remove.setAttribute('aria-label', `Eliminar pregunta ${index}`);
        header.append(title, remove);

        const fields = document.createElement('div');
        fields.className = 'campos-de-comprensin';

        const promptLabel = document.createElement('label');
        promptLabel.className = 'texto-de-pregunta';
        const promptCaption = document.createElement('span');
        promptCaption.className = 'question-field-label question-prompt-label';
        promptCaption.textContent = activityFormats.conversacion.prompt;
        const prompt = document.createElement('textarea');
        prompt.className = 'descripcin24 question-prompt';
        prompt.maxLength = 2000;
        prompt.rows = 3;
        prompt.required = true;
        prompt.value = question.enunciado || '';
        promptLabel.append(promptCaption, prompt);

        const answerLabel = document.createElement('label');
        answerLabel.className = 'texto-de-pregunta';
        const answerCaption = document.createElement('span');
        answerCaption.className = 'question-field-label question-answer-label';
        answerCaption.textContent = activityFormats.conversacion.answer;
        const answer = document.createElement('textarea');
        answer.className = 'descripcin24 question-answer';
        answer.maxLength = 2000;
        answer.rows = 3;
        answer.value = question.respuesta || '';
        answerLabel.append(answerCaption, answer);
        fields.append(promptLabel, answerLabel);

        const typeLabel = document.createElement('label');
        typeLabel.className = 'question-type-label';
        typeLabel.textContent = 'Habilidad: ';
        const type = document.createElement('select');
        type.className = 'entrada4 question-type';
        type.setAttribute('aria-label', `Habilidad de la pregunta ${index}`);
        Object.entries(questionLabels).forEach(([value, label]) => {
            const option = document.createElement('option');
            option.value = value;
            option.textContent = label;
            type.append(option);
        });
        type.value = questionLabels[question.tipo] ? question.tipo : 'recordar';
        typeLabel.append(type);
        card.append(header, typeLabel, fields);
        list.append(card);

        remove.addEventListener('click', () => {
            if (list.children.length <= 1) {
                showMessage(app, 'La actividad debe conservar al menos una pregunta.');
                return;
            }
            card.remove();
            refreshQuestionLabels(app);
        });
        refreshQuestionLabels(app);
    }

    function addActivityContent(app, type, item = {}) {
        const list = app.querySelector('#activity-content-list');
        if (list.children.length >= 20) {
            showMessage(app, 'Una actividad puede tener como máximo 20 elementos.');
            return;
        }
        const labels = contentLabels[type];
        const card = document.createElement('article');
        card.className = 'editor-de-pregunta activity-content-item';
        const header = document.createElement('div');
        header.className = 'identificacin-y-eliminacin';
        const title = document.createElement('span');
        title.className = 'etiqueta5 activity-content-number';
        const moveUp = document.createElement('button');
        moveUp.type = 'button';
        moveUp.className = 'activity-content-move';
        moveUp.textContent = 'Subir';
        moveUp.setAttribute('aria-label', 'Subir escena');
        const moveDown = document.createElement('button');
        moveDown.type = 'button';
        moveDown.className = 'activity-content-move';
        moveDown.textContent = 'Bajar';
        moveDown.setAttribute('aria-label', 'Bajar escena');
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'eliminar-actividad remove-activity-content';
        remove.textContent = 'Eliminar';
        header.append(title);
        if (type === 'ordena-historia') header.append(moveUp, moveDown);
        header.append(remove);

        const fields = document.createElement('div');
        fields.className = 'campos-de-comprensin';
        const makeField = (labelText, className, value) => {
            const label = document.createElement('label');
            label.className = 'texto-de-pregunta';
            const caption = document.createElement('span');
            caption.className = 'question-field-label';
            caption.textContent = labelText;
            const input = document.createElement('textarea');
            input.className = `descripcin24 ${className}`;
            input.maxLength = 255;
            input.rows = 2;
            input.required = true;
            input.value = value || '';
            label.append(caption, input);
            return label;
        };
        const leftValue = type === 'ordena-historia' ? item : item.frente;
        fields.append(makeField(labels.left, 'activity-content-left', leftValue));
        if (pairFormats.has(type)) {
            fields.append(makeField(labels.right, 'activity-content-right', item.reverso));
        }
        card.append(header, fields);
        list.append(card);
        remove.setAttribute('aria-label', `Eliminar ${labels.item.toLocaleLowerCase()}`);
        remove.addEventListener('click', () => {
            card.remove();
            refreshActivityContentLabels(app, type);
        });
        moveUp.addEventListener('click', () => {
            if (card.previousElementSibling) list.insertBefore(card, card.previousElementSibling);
            refreshActivityContentLabels(app, type);
        });
        moveDown.addEventListener('click', () => {
            if (card.nextElementSibling) list.insertBefore(card.nextElementSibling, card);
            refreshActivityContentLabels(app, type);
        });
        refreshActivityContentLabels(app, type);
    }

    function refreshActivityContentLabels(app, type) {
        const items = [...app.querySelectorAll('#activity-content-list .activity-content-item')];
        const label = contentLabels[type].item;
        items.forEach((card, index) => {
            card.querySelector('.activity-content-number').textContent = `${label} ${index + 1}`;
            card.querySelector('.remove-activity-content')
                .setAttribute('aria-label', `Eliminar ${label.toLocaleLowerCase()} ${index + 1}`);
            const [moveUp, moveDown] = card.querySelectorAll('.activity-content-move');
            if (moveUp) {
                moveUp.disabled = index === 0;
                moveUp.setAttribute('aria-label', `Subir escena ${index + 1}`);
                moveDown.disabled = index === items.length - 1;
                moveDown.setAttribute('aria-label', `Bajar escena ${index + 1}`);
            }
        });
        app.querySelector('#activity-content-count').textContent =
            `${items.length} ${items.length === 1 ? 'elemento' : 'elementos'}`;
    }

    function updateActivityType(app) {
        const type = app.querySelector('#activity-type').value;
        const questionMode = Boolean(activityFormats[type]);
        const questionFields = app.querySelector('#question-activity-fields');
        const gameFields = app.querySelector('#game-activity-fields');
        questionFields.hidden = !questionMode;
        gameFields.hidden = questionMode;
        questionFields.querySelectorAll('input, textarea, select, button').forEach((field) => {
            field.disabled = !questionMode;
        });
        gameFields.querySelectorAll('input, textarea, select, button').forEach((field) => {
            field.disabled = questionMode;
        });
        app.querySelector('#activity-type-description').textContent =
            activityFormats[type]?.description
            || (type === 'ordena-historia'
                ? 'El grupo coloca en orden los momentos principales del cuento.'
                : type === 'vocabulario'
                    ? 'Relaciona cada palabra con su significado y comenta las pistas del contexto.'
                    : 'Encuentra las tarjetas que forman cada pareja del cuento.');
        app.querySelector('#add-activity-content-label').textContent = contentLabels[type]?.add || 'Agregar elemento';
        app.querySelector('#question-prompt-heading').textContent =
            (activityFormats[type]?.prompt || 'Consigna para el grupo').toLocaleUpperCase();
        app.querySelector('#question-answer-heading').textContent =
            (activityFormats[type]?.answer || 'RESPUESTA DE APOYO').toLocaleUpperCase();
        app.querySelector('#question-activity-help').textContent =
            activityFormats[type]?.help || 'Las respuestas de apoyo son orientativas.';
        app.querySelectorAll('.question-prompt-label').forEach((label) => {
            label.textContent = activityFormats[type]?.prompt || 'Consigna para el grupo';
        });
        app.querySelectorAll('.question-answer-label').forEach((label) => {
            label.textContent = activityFormats[type]?.answer || 'Respuesta de apoyo';
        });
        app.querySelectorAll('.question-type-label').forEach((label) => {
            label.hidden = type !== 'conversacion';
        });
        if (questionMode) refreshQuestionLabels(app);
    }

    function refreshQuestionLabels(app) {
        const type = app.querySelector('#activity-type').value;
        const itemLabel = type === 'conversacion' ? 'pregunta' : 'consigna';
        const questions = [...app.querySelectorAll('#question-list .editor-de-pregunta')];
        questions.forEach((card, index) => {
            const label = card.querySelector('.question-number');
            const type = card.querySelector('.question-type');
            label.textContent = itemLabel === 'pregunta'
                ? `Pregunta ${index + 1} · ${questionLabels[type.value]}`
                : `Consigna ${index + 1}`;
            card.querySelector('.remove-question')
                .setAttribute('aria-label', `Eliminar ${itemLabel} ${index + 1}`);
        });
        app.querySelector('#question-count').textContent =
            `${questions.length} ${itemLabel}${questions.length === 1 ? '' : 's'}`;
    }

    function fillOptions(select, options, placeholder, selected) {
        select.replaceChildren();
        const first = document.createElement('option');
        first.value = '';
        first.textContent = placeholder;
        select.append(first);
        options.forEach((item) => {
            const option = document.createElement('option');
            option.value = item.id;
            option.textContent = item.nombre;
            select.append(option);
        });
        if (selected != null) select.value = String(selected);
    }

    function updateAssetDisplay(app, type, asset) {
        if (type === 'book') {
            const hidden = app.querySelector('[name="archivo_url"]');
            hidden.value = asset?.url || '';
            app.querySelector('#book-file-name').textContent = asset?.name || 'No hay PDF seleccionado';
            return;
        }

        const hidden = app.querySelector('[name="portada_url"]');
        const image = app.querySelector('#cover-image');
        const placeholder = app.querySelector('#cover-placeholder');
        hidden.value = asset?.url || '';
        image.hidden = !asset?.url;
        image.src = asset?.url || '';
        placeholder.hidden = Boolean(asset?.url);
    }

    function bindAssetPicker(app, buttonId, type) {
        app.querySelector(buttonId).addEventListener('click', async () => {
            showMessage(app, '');
            try {
                const result = await window.api.catalog.selectAsset(type);
                if (!result.success) {
                    showMessage(app, result.error || 'No se pudo seleccionar el archivo.');
                    return;
                }
                if (!result.cancelled) updateAssetDisplay(app, type, result.data);
            } catch (error) {
                showMessage(app, error.message || 'No se pudo seleccionar el archivo.');
            }
        });
    }

    function collectManualPages(app) {
        return [...app.querySelectorAll('.manual-page-card')].map((card) => ({
            imagen_url: card.querySelector('.manual-page-image-url').value,
            texto: card.querySelector('.manual-page-text').value
        }));
    }

    function renderManualPages(app, count, initialPages = collectManualPages(app)) {
        const list = app.querySelector('#manual-pages-list');
        const pages = Array.from({ length: count }, (_, index) => initialPages[index] || {});
        list.replaceChildren();

        pages.forEach((page, index) => {
            const card = document.createElement('article');
            card.className = 'manual-page-card';

            const imageWrap = document.createElement('div');
            imageWrap.className = 'manual-page-image';
            const preview = document.createElement('img');
            preview.alt = `Imagen de la página ${index + 1}`;
            preview.hidden = !page.imagen_url;
            if (page.imagen_url) preview.src = page.imagen_url;
            const imagePlaceholder = document.createElement('span');
            imagePlaceholder.textContent = page.imagen_url ? '' : 'Sin imagen seleccionada';
            imagePlaceholder.hidden = Boolean(page.imagen_url);
            const imageButton = document.createElement('button');
            imageButton.className = 'manual-page-image-button';
            imageButton.type = 'button';
            imageButton.textContent = page.imagen_url ? 'Cambiar imagen' : 'Seleccionar imagen';
            const imageUrl = document.createElement('input');
            imageUrl.className = 'manual-page-image-url';
            imageUrl.type = 'hidden';
            imageUrl.value = page.imagen_url || '';
            imageWrap.append(preview, imagePlaceholder, imageButton, imageUrl);

            const fields = document.createElement('div');
            fields.className = 'manual-page-fields';
            const pageTitle = document.createElement('div');
            pageTitle.className = 'etiqueta3';
            pageTitle.textContent = `Página ${index + 1}`;
            const textLabel = document.createElement('label');
            textLabel.className = 'campo';
            const textCaption = document.createElement('span');
            textCaption.className = 'etiqueta3';
            textCaption.textContent = 'Texto de la página *';
            const text = document.createElement('textarea');
            text.className = 'manual-page-text';
            text.maxLength = 10000;
            text.placeholder = 'Escribe el párrafo que se mostrará junto a la imagen…';
            text.required = true;
            text.value = page.texto || '';
            textLabel.append(textCaption, text);
            fields.append(pageTitle, textLabel);
            card.append(imageWrap, fields);
            list.append(card);

            imageButton.addEventListener('click', async () => {
                showMessage(app, '');
                imageButton.disabled = true;
                try {
                    const result = await window.api.catalog.selectAsset('pageImage');
                    if (!result.success) {
                        showMessage(app, result.error || `No se pudo seleccionar la imagen de la página ${index + 1}.`);
                        return;
                    }
                    if (result.cancelled) return;
                    imageUrl.value = result.data.url;
                    preview.src = result.data.url;
                    preview.hidden = false;
                    imagePlaceholder.hidden = true;
                    imageButton.textContent = 'Cambiar imagen';
                } catch (error) {
                    showMessage(app, error.message || `No se pudo seleccionar la imagen de la página ${index + 1}.`);
                } finally {
                    imageButton.disabled = false;
                }
            });
        });
    }

    function initialize(app, navigate, params = new URLSearchParams()) {
        const form = app.querySelector('#book-form');
        const activitySection = app.querySelector('#activity-section');
        const activityRemoved = app.querySelector('#activity-removed');
        const activityType = app.querySelector('#activity-type');
        const bookFields = app.querySelector('[data-book-fields]');
        const saveButton = app.querySelector('#save-book');
        const pagesField = form.elements.namedItem('paginas');
        const pdfSource = app.querySelector('#book-pdf-source');
        const manualPagesEditor = app.querySelector('#manual-pages-editor');
        const manualModeRadios = [...app.querySelectorAll('[name="book-source-mode"]')];
        const bookId = params.get('bookId');
        const activityMode = params.get('mode') === 'activity';
        const activityId = params.get('activityId');
        const newActivity = params.get('new') === '1';
        let activityEnabled = true;
        let manualPages = [];
        app.classList.toggle('activity-only-editor', activityMode);
        saveButton.disabled = true;
        saveButton.querySelector('.etiqueta5').textContent = 'Cargando…';

        const isManualMode = () => form.elements.namedItem('book-source-mode').value === 'manual';
        const updateSourceMode = () => {
            const manual = isManualMode();
            pdfSource.hidden = manual;
            manualPagesEditor.hidden = !manual;
            pagesField.required = manual;
            app.querySelector('#pages-label').textContent = manual ? 'Páginas *' : 'Páginas';
            app.querySelectorAll('.manual-page-text').forEach((field) => {
                field.required = manual;
            });
            if (manual) {
                const count = Number(pagesField.value);
                if (Number.isSafeInteger(count) && count >= 1 && count <= 200
                    && app.querySelectorAll('.manual-page-card').length !== count) {
                    renderManualPages(app, count);
                }
            }
        };

        const setActivityEnabled = (enabled) => {
            activityEnabled = enabled;
            activitySection.hidden = !enabled;
            activityRemoved.hidden = !activityMode || enabled;
            activitySection.querySelectorAll('input, textarea, select, button').forEach((field) => {
                field.disabled = !enabled;
            });
            if (enabled) updateActivityType(app);
        };

        if (activityMode) {
            bookFields.hidden = true;
            bookFields.querySelectorAll('input, textarea, select, button').forEach((field) => {
                field.disabled = true;
            });
            app.querySelector('#book-state-badge').hidden = true;
            setActivityEnabled(true);
            saveButton.querySelector('.etiqueta5').textContent = 'Cargando…';
        } else {
            bookFields.hidden = false;
            app.querySelector('#book-state-badge').hidden = false;
            setActivityEnabled(false);
        }

        const load = async () => {
            let book = null;
            if (bookId) {
                const bookResult = await window.api.catalog.get(bookId, activityId);
                if (!bookResult.success) throw new Error(bookResult.error);
                book = bookResult.data;
            }

            if (activityMode && !book) {
                throw new Error('Selecciona un libro para administrar su actividad.');
            }

            if (!activityMode) {
                const optionsResult = await window.api.catalog.getOptions();
                if (!optionsResult.success) throw new Error(optionsResult.error);
                fillOptions(form.elements.namedItem('id_grado'), optionsResult.data.grades,
                    'Selecciona un grado', book?.id_grado);
                fillOptions(form.elements.namedItem('id_categoria'), optionsResult.data.categories,
                    'Selecciona una categoría', book?.id_categoria);
            }

            if (!book) {
                app.querySelector('#editor-title').textContent = 'Agregar libro';
                app.querySelector('#editor-subtitle').textContent = 'Completa los datos del libro.';
                saveButton.querySelector('.etiqueta5').textContent = 'Guardar libro';
                bookFields.hidden = false;
                bookFields.querySelectorAll('input, textarea, select, button').forEach((field) => {
                    field.disabled = false;
                });
                app.querySelector('#book-state-badge').hidden = false;
                setActivityEnabled(false);
                updateSourceMode();
                return;
            }

            app.querySelector('#editor-title').textContent = activityMode ? 'Administrar actividad' : 'Editar libro';
            app.querySelector('#editor-subtitle').textContent = activityMode
                ? `Actividad del libro: ${book.titulo}`
                : 'Actualiza los datos y la publicación de este libro.';
            if (activityMode) {
                bookFields.hidden = true;
                bookFields.querySelectorAll('input, textarea, select, button').forEach((field) => {
                    field.disabled = true;
                });
                app.querySelector('#book-state-badge').hidden = true;
                setActivityEnabled(true);
                saveButton.querySelector('.etiqueta5').textContent = 'Guardar actividad';
            } else {
                bookFields.hidden = false;
                bookFields.querySelectorAll('input, textarea, select, button').forEach((field) => {
                    field.disabled = false;
                });
                app.querySelector('#book-state-badge').hidden = false;
                activityRemoved.hidden = true;
                setActivityEnabled(false);
                saveButton.querySelector('.etiqueta5').textContent = 'Guardar cambios';
            }

            if (activityMode) {
                if (newActivity) {
                    addQuestion(app);
                } else if (book.activity) {
                    setField(form, 'activity-title', book.activity.titulo);
                    setField(form, 'activity-minutes', book.activity.minutos);
                    setField(form, 'activity-instructions', book.activity.instrucciones);
                    activityType.value = book.activity.tipo || 'conversacion';
                    if (contentLabels[activityType.value]) {
                        (book.activity.contenido || []).forEach((item) =>
                            addActivityContent(app, activityType.value, item));
                    } else {
                        book.activity.preguntas.forEach((question) => addQuestion(app, question));
                    }
                } else {
                    addQuestion(app);
                }
                updateActivityType(app);
                return;
            }

            setField(form, 'titulo', book.titulo);
            setField(form, 'autor', book.autor);
            setField(form, 'ilustrador', book.ilustrador);
            setField(form, 'id_grado', book.id_grado);
            setField(form, 'id_categoria', book.id_categoria);
            setField(form, 'paginas', book.paginas);
            setField(form, 'minutos_lectura', book.minutos_lectura);
            setField(form, 'descripcion', book.descripcion);
            setField(form, 'estado', book.estado);
            updateAssetDisplay(app, 'book', book.archivo_url
                ? { url: book.archivo_url, name: assetName(book.archivo_url) }
                : null);
            updateAssetDisplay(app, 'cover', book.portada_url
                ? { url: book.portada_url, name: '' }
                : null);
            app.querySelector('#book-state-badge').textContent = book.estado;
            manualPages = book.paginas_contenido || [];
            manualModeRadios.find((radio) => {
                radio.checked = radio.value === (book.tipo_contenido || 'pdf');
                return radio.checked;
            });
            renderManualPages(app, manualPages.length, manualPages);
            updateSourceMode();
        };

        form.elements.namedItem('estado').addEventListener('change', (event) => {
            app.querySelector('#book-state-badge').textContent = event.target.value;
        });
        app.querySelector('#add-question').addEventListener('click', () => {
            showMessage(app, '');
            addQuestion(app);
        });
        app.querySelector('#add-activity-content').addEventListener('click', () => {
            showMessage(app, '');
            addActivityContent(app, activityType.value);
        });
        activityType.addEventListener('change', () => updateActivityType(app));
        app.querySelector('#question-list').addEventListener('change', (event) => {
            if (event.target.matches('.question-type')) refreshQuestionLabels(app);
        });
        app.querySelector('#remove-activity').addEventListener('click', () => {
            if (!window.confirm('¿Quitar la actividad y sus preguntas de este libro?')) return;
            setActivityEnabled(false);
        });
        app.querySelector('#restore-activity').addEventListener('click', () => setActivityEnabled(true));
        app.querySelector('#cancelar-actividad').addEventListener('click', () => {
            navigate(activityMode ? '#activities-admin' : '#books-admin');
        });
        manualModeRadios.forEach((radio) => radio.addEventListener('change', updateSourceMode));
        pagesField.addEventListener('change', () => {
            if (!isManualMode()) return;
            const count = Number(pagesField.value);
            if (!Number.isSafeInteger(count) || count < 1 || count > 200) {
                app.querySelector('#manual-pages-list').replaceChildren();
                return;
            }
            renderManualPages(app, count);
        });
        bindAssetPicker(app, '#choose-book-file', 'book');
        bindAssetPicker(app, '#choose-cover-file', 'cover');
        app.querySelector('#clear-cover-file').addEventListener('click', () => {
            updateAssetDisplay(app, 'cover', null);
        });

        form.addEventListener('submit', async (event) => {
            event.preventDefault();
            showMessage(app, '');
            if (!form.reportValidity()) return;

            const fields = new FormData(form);
            if (activityMode) {
                const type = activityType.value;
                const gameActivity = Boolean(contentLabels[type]);
                const questions = gameActivity ? [] : [...app.querySelectorAll('#question-list .editor-de-pregunta')].map((card) => ({
                    enunciado: card.querySelector('.question-prompt').value,
                    respuesta: card.querySelector('.question-answer').value,
                    tipo: card.querySelector('.question-type').value
                }));
                const content = gameActivity
                    ? [...app.querySelectorAll('#activity-content-list .activity-content-item')].map((card) => {
                        const left = card.querySelector('.activity-content-left').value;
                        if (type === 'ordena-historia') return left;
                        return { frente: left, reverso: card.querySelector('.activity-content-right').value };
                    })
                    : [];
                const activity = activityEnabled ? {
                    titulo: fields.get('activity-title'),
                    instrucciones: fields.get('activity-instructions'),
                    minutos: fields.get('activity-minutes'),
                    id_actividad: activityId ? Number(activityId) : undefined,
                    tipo: type,
                    contenido: content,
                    preguntas: questions
                } : null;
                saveButton.disabled = true;
                const originalText = saveButton.querySelector('.etiqueta5').textContent;
                saveButton.querySelector('.etiqueta5').textContent = 'Guardando…';
                try {
                    const result = await window.api.catalog.saveActivity(bookId, activity);
                    if (!result.success) {
                        showMessage(app, result.error || 'No se pudo guardar la actividad.');
                        return;
                    }
                    navigate('#activities-admin?saved=1');
                } catch (error) {
                    showMessage(app, error.message || 'No se pudo guardar la actividad.');
                } finally {
                    saveButton.disabled = false;
                    saveButton.querySelector('.etiqueta5').textContent = originalText;
                }
                return;
            }

            const contentType = fields.get('book-source-mode');
            const pages = contentType === 'manual' ? collectManualPages(app) : [];
            if (contentType === 'manual') {
                const pageCount = Number(fields.get('paginas'));
                if (!Number.isSafeInteger(pageCount) || pageCount < 1 || pageCount > 200
                    || pages.length !== pageCount) {
                    showMessage(app, 'Indica un número de páginas válido y completa el contenido de cada una.');
                    return;
                }
                const missingImage = pages.findIndex((page) => !page.imagen_url);
                if (missingImage !== -1) {
                    showMessage(app, `Selecciona una imagen para la página ${missingImage + 1}.`);
                    return;
                }
            } else if (!fields.get('archivo_url')) {
                showMessage(app, 'Selecciona el archivo PDF del libro.');
                return;
            }
            const payload = {
                id_libro: bookId,
                titulo: fields.get('titulo'),
                autor: fields.get('autor'),
                ilustrador: fields.get('ilustrador'),
                id_grado: fields.get('id_grado'),
                id_categoria: fields.get('id_categoria'),
                paginas: fields.get('paginas'),
                minutos_lectura: fields.get('minutos_lectura'),
                descripcion: fields.get('descripcion'),
                estado: fields.get('estado'),
                tipo_contenido: contentType,
                archivo_url: contentType === 'pdf' ? fields.get('archivo_url') : '',
                paginas_contenido: pages,
                portada_url: fields.get('portada_url')
            };

            saveButton.disabled = true;
            const originalText = saveButton.querySelector('.etiqueta5').textContent;
            saveButton.querySelector('.etiqueta5').textContent = 'Guardando…';
            try {
                const result = await window.api.catalog.save(payload);
                if (!result.success) {
                    showMessage(app, result.error || 'No se pudieron guardar los cambios.');
                    return;
                }
                navigate('#books-admin?saved=1');
            } catch (error) {
                showMessage(app, error.message || 'No se pudieron guardar los cambios.');
            } finally {
                saveButton.disabled = false;
                saveButton.querySelector('.etiqueta5').textContent = originalText;
            }
        });

        load().then(() => {
            saveButton.disabled = false;
        }).catch((error) => {
            showMessage(app, error.message || 'No se pudo cargar el formulario.');
            saveButton.disabled = true;
        });
    }

    window.ActivityFormController = { initialize };
})();
