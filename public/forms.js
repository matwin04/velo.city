// Navbar burger toggle
document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll(".navbar-burger").forEach((burger) => {
    burger.addEventListener("click", () => {
      const target = document.getElementById(burger.dataset.target);
      burger.classList.toggle("is-active");
      target?.classList.toggle("is-active");
    });
  });

  // Forms with data-api submit JSON and show errors in a .notification inside the form
  document.querySelectorAll("form[data-api]").forEach((form) => {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const note = form.querySelector(".notification");
      const button = form.querySelector("button[type=submit]");
      button?.classList.add("is-loading");
      if (note) note.classList.add("is-hidden");
      try {
        const res = await fetch(form.dataset.api, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(Object.fromEntries(new FormData(form))),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Something went wrong");
        if (form.dataset.redirect) {
          window.location.href = form.dataset.redirect.replace(":username", data.username ?? "");
        } else {
          form.reset();
          if (note) {
            note.textContent = data.message || "Saved";
            note.className = "notification is-success is-light";
          }
        }
      } catch (err) {
        if (note) {
          note.textContent = err.message;
          note.className = "notification is-danger is-light";
        }
      } finally {
        button?.classList.remove("is-loading");
      }
    });
  });
});
