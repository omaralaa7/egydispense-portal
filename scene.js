/* The two buttons above the counter (Ziad, 22 Dec): the chosen person moves as if talking, and their words show under the scene.
   Used by the portal and by the online demo. The words are texts the student has already seen: data-patient and data-pharmacist on .talk. */
(() => {
  let timer;
  function speak(scene, who, show = true) {
    const talk = scene.querySelector('.talk'), words = talk?.dataset[who] || '';
    clearTimeout(timer);
    scene.querySelectorAll('.face').forEach(f => f.classList.toggle('speaking', f.classList.contains(who)));
    scene.dataset.speaks = who;
    scene.querySelectorAll('[data-speak]').forEach(b => b.setAttribute('aria-pressed', b.dataset.speak === who));
    if (show && talk) {
      const bubble = document.createElement('div');
      bubble.className = 'bubble' + (who === 'pharmacist' ? ' me' : ''); bubble.dir = 'auto'; bubble.textContent = words;
      talk.replaceChildren(bubble); talk.setAttribute('role', 'status'); scene.classList.add('talking');
    }
    timer = setTimeout(() => scene.querySelectorAll('.speaking').forEach(f => f.classList.remove('speaking')), Math.min(9000, Math.max(2500, words.length * 65)));
  }
  document.addEventListener('click', ev => { const b = ev.target.closest('.scene [data-speak]'); if (b) speak(b.closest('.scene'), b.dataset.speak); });
  // When a page opens with somebody talking, that person moves at once.
  window.sceneStarts = () => {
    // On a phone the pharmacy fills the screen, so after the first page go to the answer's result and the next question under it.
    const work = innerWidth <= 800 && document.querySelector('.at-counter:not(.at-shelf) .scene:not(.first)') && document.querySelector('.work');
    if (work) work.scrollIntoView({ block: 'start' }); else if (document.querySelector('.at-shelf')) scrollTo(0, 0);
    const s = document.querySelector('.scene.talking[data-speaks]'); if (s && s.dataset.speaks) speak(s, s.dataset.speaks, false);
  };
})();
