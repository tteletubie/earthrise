(() => {
    function initialize(app, navigate, params) {
        window.ProjectionController?.initializeSidebar(app);
        const activityContent = app.querySelector('.actividad-en-proyeccin');
        const decreaseContent = app.querySelector('#decreaseActivityContent');
        const increaseContent = app.querySelector('#increaseActivityContent');
        let contentZoom = 1;
        const updateContentZoom = () => {
            activityContent?.style.setProperty('--activity-content-zoom', String(contentZoom));
            if (decreaseContent) decreaseContent.disabled = contentZoom <= 0.7;
            if (increaseContent) increaseContent.disabled = contentZoom >= 1.3;
        };
        decreaseContent?.addEventListener('click', () => {
            contentZoom = Math.max(0.7, Math.round((contentZoom - 0.1) * 10) / 10);
            updateContentZoom();
        });
        increaseContent?.addEventListener('click', () => {
            contentZoom = Math.min(1.3, Math.round((contentZoom + 0.1) * 10) / 10);
            updateContentZoom();
        });
        updateContentZoom();

        const returnToBook = () => navigate(`#book?bookId=${encodeURIComponent(params.get('bookId'))}`);
        const backToBook = app.querySelector('#detailView');
        backToBook?.addEventListener('click', returnToBook);
        backToBook?.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                returnToBook();
            }
        });

        const returnToActivity = () => {
            const bookId = encodeURIComponent(params.get('bookId'));
            const activityId = params.get('activityId');
            navigate(`#reading-session?bookId=${bookId}${activityId ? `&activityId=${encodeURIComponent(activityId)}` : ''}`);
        };
        app.querySelector('#exitActivity')?.addEventListener('click', returnToActivity);

        const matchingGame = app.querySelector('[data-matching-game]');
        if (matchingGame) {
            const board = matchingGame.querySelector('.memory-board');
            const cards = [...board.querySelectorAll('[data-memory-card]')];
            const feedback = app.querySelector('#game-feedback');
            const progress = app.querySelector('#game-progress');
            const movesLabel = app.querySelector('#game-moves');
            let firstCard = null;
            let flipBackTimer;
            let locked = false;
            let moves = 0;
            let matches = 0;

            const shuffleCards = () => {
                for (let index = cards.length - 1; index > 0; index -= 1) {
                    const otherIndex = Math.floor(Math.random() * (index + 1));
                    [cards[index], cards[otherIndex]] = [cards[otherIndex], cards[index]];
                }
                board.replaceChildren(...cards);
            };
            const updateGameStatus = () => {
                progress.textContent = `${matches} de ${cards.length / 2} parejas`;
                movesLabel.textContent = `${moves} ${moves === 1 ? 'intento' : 'intentos'}`;
            };
            const resetGame = () => {
                window.clearTimeout(flipBackTimer);
                flipBackTimer = undefined;
                firstCard = null;
                locked = false;
                moves = 0;
                matches = 0;
                cards.forEach((card) => {
                    card.classList.remove('is-revealed', 'is-matched');
                    card.disabled = false;
                });
                shuffleCards();
                cards.forEach((card, index) => card.setAttribute('aria-label', `Voltear tarjeta ${index + 1}`));
                feedback.textContent = 'Volteen dos tarjetas para encontrar una pareja.';
                updateGameStatus();
            };

            cards.forEach((card) => card.addEventListener('click', () => {
                if (locked || card.disabled || card === firstCard) return;
                card.classList.add('is-revealed');
                card.setAttribute('aria-label', card.querySelector('.memory-card-value').textContent);
                if (!firstCard) {
                    firstCard = card;
                    return;
                }

                moves += 1;
                const secondCard = card;
                const isMatch = firstCard.dataset.pair === secondCard.dataset.pair;
                if (isMatch) {
                    firstCard.classList.add('is-matched');
                    secondCard.classList.add('is-matched');
                    firstCard.disabled = true;
                    secondCard.disabled = true;
                    firstCard = null;
                    matches += 1;
                    feedback.textContent = matches === cards.length / 2
                        ? `¡Memorama completo en ${moves} ${moves === 1 ? 'intento' : 'intentos'}!`
                        : '¡Encontraron una pareja! Busquen la siguiente.';
                    updateGameStatus();
                    return;
                }

                locked = true;
                feedback.textContent = 'No forman pareja. Prueben con otras tarjetas.';
                updateGameStatus();
                const firstSelected = firstCard;
                flipBackTimer = window.setTimeout(() => {
                    [firstSelected, secondCard].forEach((selected) => {
                        selected.classList.remove('is-revealed');
                        selected.setAttribute('aria-label', 'Voltear tarjeta');
                    });
                    firstCard = null;
                    locked = false;
                    flipBackTimer = undefined;
                }, 850);
            }));
            app.querySelector('#reset-matching-game').addEventListener('click', resetGame);
            resetGame();
        }

        const sequenceGame = app.querySelector('[data-sequence-game]');
        if (sequenceGame) {
            const options = sequenceGame.querySelector('#sequence-options');
            const items = [...options.querySelectorAll('[data-sequence-item]')];
            const answer = sequenceGame.querySelector('#sequence-answer');
            const feedback = sequenceGame.querySelector('#sequence-feedback');
            const undoButton = sequenceGame.querySelector('#undo-sequence-item');
            const checkButton = sequenceGame.querySelector('#check-sequence');
            let selectedItems = [];

            const shuffleItems = () => {
                for (let index = items.length - 1; index > 0; index -= 1) {
                    const otherIndex = Math.floor(Math.random() * (index + 1));
                    [items[index], items[otherIndex]] = [items[otherIndex], items[index]];
                }
                options.replaceChildren(...items);
            };
            const updateSequence = () => {
                answer.replaceChildren(...selectedItems.map((item, index) => {
                    const entry = document.createElement('li');
                    entry.textContent = item.textContent;
                    entry.dataset.order = item.dataset.order;
                    entry.value = index + 1;
                    return entry;
                }));
                undoButton.disabled = selectedItems.length === 0;
                checkButton.disabled = selectedItems.length !== items.length;
            };
            const resetSequence = () => {
                selectedItems = [];
                items.forEach((item) => {
                    item.disabled = false;
                    item.classList.remove('is-correct', 'is-incorrect');
                });
                feedback.textContent = 'Seleccionen los momentos en el orden que creen correcto.';
                shuffleItems();
                updateSequence();
            };

            items.forEach((item) => item.addEventListener('click', () => {
                item.disabled = true;
                selectedItems.push(item);
                item.classList.remove('is-correct', 'is-incorrect');
                updateSequence();
            }));
            undoButton.addEventListener('click', () => {
                const item = selectedItems.pop();
                if (!item) return;
                item.disabled = false;
                updateSequence();
            });
            sequenceGame.querySelector('#reset-sequence-game').addEventListener('click', resetSequence);
            checkButton.addEventListener('click', () => {
                const isCorrect = selectedItems.every((item, index) => Number(item.dataset.order) === index);
                selectedItems.forEach((item) => item.classList.toggle('is-correct', isCorrect));
                selectedItems.forEach((item) => item.classList.toggle('is-incorrect', !isCorrect));
                feedback.textContent = isCorrect
                    ? '¡Muy bien! Ordenaron la historia correctamente.'
                    : 'Ese orden no coincide todavía. Conversen y vuelvan a intentarlo.';
            });
            resetSequence();
        }

        const questions = [...app.querySelectorAll('[data-activity-question]')];
        const progress = app.querySelector('#activity-progress');
        const indicators = [...app.querySelectorAll('[data-progress-index]')];
        let currentIndex = 0;
        const showQuestion = (index) => {
            if (!questions.length) return;
            const previousIndex = currentIndex;
            currentIndex = Math.max(0, Math.min(index, questions.length - 1));
            questions.forEach((question, questionIndex) => {
                question.hidden = questionIndex !== currentIndex;
            });
            if (
                currentIndex !== previousIndex &&
                !window.matchMedia('(prefers-reduced-motion: reduce)').matches
            ) {
                questions[currentIndex].animate(
                    [
                        { opacity: 0, transform: 'translateY(12px)' },
                        { opacity: 1, transform: 'translateY(0)' }
                    ],
                    { duration: 240, easing: 'ease-out' }
                );
            }
            indicators.forEach((indicator, indicatorIndex) => {
                indicator.classList.toggle('pregunta-1', indicatorIndex === currentIndex);
                indicator.classList.toggle('pregunta-2', indicatorIndex !== currentIndex);
            });
            if (progress) progress.textContent = `Pregunta ${currentIndex + 1} de ${questions.length}`;
            const previous = app.querySelector('#previousQuestion');
            const next = app.querySelector('#siguientePreguntaContainer');
            if (previous) previous.disabled = currentIndex === 0;
            if (next) next.disabled = currentIndex === questions.length - 1;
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
