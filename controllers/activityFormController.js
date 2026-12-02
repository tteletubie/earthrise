(() => {
    const questionLabels = {
        recordar: 'Recordar',
        comprender: 'Comprender',
        conectar: 'Conectar'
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
        promptCaption.className = 'question-field-label';
        promptCaption.textContent = 'Pregunta para el grupo';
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
        answerCaption.className = 'question-field-label';
        answerCaption.textContent = 'Respuesta de apoyo';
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

    function refreshQuestionLabels(app) {
        const questions = [...app.querySelectorAll('#question-list .editor-de-pregunta')];
        questions.forEach((card, index) => {
            const label = card.querySelector('.question-number');
            const type = card.querySelector('.question-type');
            label.textContent = `Pregunta ${index + 1} · ${questionLabels[type.value]}`;
            card.querySelector('.remove-question').setAttribute('aria-label', `Eliminar pregunta ${index + 1}`);
        });
        app.querySelector('#question-count').textContent =
            `${questions.length} ${questions.length === 1 ? 'pregunta' : 'preguntas'}`;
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

    function initialize(app, navigate, params = new URLSearchParams()) {
        const form = app.querySelector('#book-form');
        const activitySection = app.querySelector('#activity-section');
        const activityRemoved = app.querySelector('#activity-removed');
        const saveButton = app.querySelector('#save-book');
        const bookId = params.get('bookId');
        let activityEnabled = true;
        saveButton.disabled = true;
        saveButton.querySelector('.etiqueta5').textContent = 'Cargando…';

        const setActivityEnabled = (enabled) => {
            activityEnabled = enabled;
            activitySection.hidden = !enabled;
            activityRemoved.hidden = enabled;
            activitySection.querySelectorAll('input, textarea, select, button').forEach((field) => {
                field.disabled = !enabled;
            });
        };

        const load = async () => {
            const optionsResult = await window.api.catalog.getOptions();
            if (!optionsResult.success) throw new Error(optionsResult.error);

            let book = null;
            if (bookId) {
                const bookResult = await window.api.catalog.get(bookId);
                if (!bookResult.success) throw new Error(bookResult.error);
                book = bookResult.data;
            }

            fillOptions(form.elements.namedItem('id_grado'), optionsResult.data.grades,
                'Selecciona un grado', book?.id_grado);
            fillOptions(form.elements.namedItem('id_categoria'), optionsResult.data.categories,
                'Selecciona una categoría', book?.id_categoria);

            if (!book) {
                app.querySelector('#editor-title').textContent = 'Agregar libro y actividad';
                saveButton.querySelector('.etiqueta5').textContent = 'Guardar libro';
                addQuestion(app);
                return;
            }

            app.querySelector('#editor-title').textContent = 'Editar libro y actividad';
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

            if (book.activity) {
                setField(form, 'activity-title', book.activity.titulo);
                setField(form, 'activity-minutes', book.activity.minutos);
                setField(form, 'activity-instructions', book.activity.instrucciones);
                book.activity.preguntas.forEach((question) => addQuestion(app, question));
            } else {
                addQuestion(app);
            }
        };

        form.elements.namedItem('estado').addEventListener('change', (event) => {
            app.querySelector('#book-state-badge').textContent = event.target.value;
        });
        app.querySelector('#add-question').addEventListener('click', () => {
            showMessage(app, '');
            addQuestion(app);
        });
        app.querySelector('#question-list').addEventListener('change', (event) => {
            if (event.target.matches('.question-type')) refreshQuestionLabels(app);
        });
        app.querySelector('#remove-activity').addEventListener('click', () => {
            if (!window.confirm('¿Quitar la actividad y sus preguntas de este libro?')) return;
            setActivityEnabled(false);
        });
        app.querySelector('#restore-activity').addEventListener('click', () => setActivityEnabled(true));
        app.querySelector('#cancelar-actividad').addEventListener('click', () => navigate('#books-admin'));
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
            const archivoUrl = fields.get('archivo_url');
            if (!archivoUrl) {
                showMessage(app, 'Selecciona el archivo PDF del libro.');
                return;
            }
            const questions = [...app.querySelectorAll('#question-list .editor-de-pregunta')].map((card) => ({
                enunciado: card.querySelector('.question-prompt').value,
                respuesta: card.querySelector('.question-answer').value,
                tipo: card.querySelector('.question-type').value
            }));
            const activity = activityEnabled ? {
                titulo: fields.get('activity-title'),
                instrucciones: fields.get('activity-instructions'),
                minutos: fields.get('activity-minutes'),
                preguntas: questions
            } : null;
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
                archivo_url: archivoUrl,
                portada_url: fields.get('portada_url'),
                activity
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
            if (params.get('focus') === 'activity') {
                activitySection.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        }).catch((error) => {
            showMessage(app, error.message || 'No se pudo cargar el formulario.');
            saveButton.disabled = true;
        });
    }

    window.ActivityFormController = { initialize };
})();
