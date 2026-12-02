(() => {
    function initialize(app, navigate, params) {
        const returnToBook = () => navigate(`#book?bookId=${encodeURIComponent(params.get('bookId'))}`);
        const backToBook = app.querySelector('#detailView');
        backToBook?.addEventListener('click', returnToBook);
        backToBook?.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                returnToBook();
            }
        });

        app.querySelector('#exitActivity')?.addEventListener('click', returnToBook);

        const questions = [...app.querySelectorAll('[data-activity-question]')];
        const progress = app.querySelector('#activity-progress');
        const indicators = [...app.querySelectorAll('[data-progress-index]')];
        let currentIndex = 0;
        const showQuestion = (index) => {
            if (!questions.length) return;
            currentIndex = Math.max(0, Math.min(index, questions.length - 1));
            questions.forEach((question, questionIndex) => {
                question.hidden = questionIndex !== currentIndex;
            });
            indicators.forEach((indicator, indicatorIndex) => {
                indicator.classList.toggle('pregunta-1', indicatorIndex === currentIndex);
                indicator.classList.toggle('pregunta-2', indicatorIndex !== currentIndex);
            });
            if (progress) progress.textContent = `Pregunta ${currentIndex + 1} de ${questions.length}`;
            const previous = app.querySelector('#previousQuestion');
            const next = app.querySelector('#siguientePreguntaContainer');
            if (previous) previous.setAttribute('aria-disabled', String(currentIndex === 0));
            if (next) next.setAttribute('aria-disabled', String(currentIndex === questions.length - 1));
        };
        const bindActivation = (element, action) => {
            if (!element) return;
            element.addEventListener('click', action);
            element.addEventListener('keydown', (event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    action();
                }
            });
        };
        bindActivation(app.querySelector('#previousQuestion'), () => showQuestion(currentIndex - 1));
        bindActivation(app.querySelector('#siguientePreguntaContainer'), () => showQuestion(currentIndex + 1));
        app.querySelectorAll('[data-answer-toggle]').forEach((button) => {
            button.addEventListener('click', () => {
                const question = questions[Number(button.dataset.questionIndex)];
                const answer = question?.querySelector('[data-answer]');
                if (!answer) return;
                answer.hidden = !answer.hidden;
                button.setAttribute('aria-expanded', String(!answer.hidden));
                const label = button.querySelector('span');
                if (label) label.textContent = answer.hidden ? 'Mostrar respuesta' : 'Ocultar respuesta';
            });
        });
        showQuestion(0);
    }

    window.ActivityStudentsController = { initialize };
})();
