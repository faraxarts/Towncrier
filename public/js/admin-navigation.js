(() => {
  "use strict";

  const sidebar = document.getElementById("adminSidebar");
  const toggle = document.getElementById("adminMenuToggle");
  const closeButton = document.getElementById("adminMenuClose");
  const overlay = document.getElementById("adminSidebarOverlay");

  if (!sidebar || !toggle || !closeButton || !overlay) {
    return;
  }

  const mobileScreen = window.matchMedia(
    "(max-width: 1023px)"
  );

  let menuOpen = false;

  function openMenu() {
    if (!mobileScreen.matches || menuOpen) {
      return;
    }

    menuOpen = true;

    sidebar.inert = false;
    sidebar.classList.add("is-open");

    sidebar.setAttribute("role", "dialog");
    sidebar.setAttribute("aria-modal", "true");

    overlay.hidden = false;

    toggle.setAttribute("aria-expanded", "true");

    document.body.classList.add(
      "admin-navigation-open"
    );

    closeButton.focus();
  }

  function closeMenu(restoreFocus = true) {
    const wasOpen = menuOpen;

    menuOpen = false;

    if (
      restoreFocus &&
      wasOpen &&
      mobileScreen.matches
    ) {
      toggle.focus();
    }

    sidebar.classList.remove("is-open");

    sidebar.removeAttribute("role");
    sidebar.removeAttribute("aria-modal");

    overlay.hidden = true;

    toggle.setAttribute("aria-expanded", "false");

    document.body.classList.remove(
      "admin-navigation-open"
    );

    sidebar.inert = mobileScreen.matches;
  }

  function updateLayout() {
    closeMenu(false);

    document.body.classList.toggle(
      "admin-mobile-layout",
      mobileScreen.matches
    );

    sidebar.inert = mobileScreen.matches;
  }

  toggle.addEventListener("click", openMenu);

  closeButton.addEventListener("click", () => {
    closeMenu();
  });

  overlay.addEventListener("click", () => {
    closeMenu();
  });

  sidebar.querySelectorAll("a").forEach(link => {
    link.addEventListener("click", () => {
      closeMenu(false);
    });
  });

  document.addEventListener("keydown", event => {
    if (!menuOpen) {
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      closeMenu();
      return;
    }

    if (event.key !== "Tab") {
      return;
    }

    const focusable = Array.from(
      sidebar.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]), [tabindex="0"]'
      )
    ).filter(element => {
      return element.getClientRects().length > 0;
    });

    if (!focusable.length) {
      return;
    }

    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (
      event.shiftKey &&
      (
        document.activeElement === first ||
        !sidebar.contains(document.activeElement)
      )
    ) {
      event.preventDefault();
      last.focus();
    } else if (
      !event.shiftKey &&
      (
        document.activeElement === last ||
        !sidebar.contains(document.activeElement)
      )
    ) {
      event.preventDefault();
      first.focus();
    }
  });

  mobileScreen.addEventListener(
    "change",
    updateLayout
  );

  updateLayout();
})();