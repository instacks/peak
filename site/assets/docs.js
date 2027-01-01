// Documentation helpers: the customizer and the custom-theme badge (copy buttons, the table of
// contents and command/commandfor in older browsers: Peak's scripts). Nothing here is part of Peak.
(() => {
  const KEY = "peak-docs-theme";
  const root = document.documentElement;

  const load = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) || "{}");
      return Object.fromEntries(Object.entries(saved).filter(([k, v]) => k.startsWith("--peak-") && typeof v === "string"));
    } catch {
      return {};
    }
  };
  const save = (theme) => {
    try {
      if (Object.keys(theme).length) localStorage.setItem(KEY, JSON.stringify(theme));
      else localStorage.removeItem(KEY);
    } catch {
      // Storage blocked: the theme still applies to this page
    }
  };

  // ---------------------------------------------------------------------------------------------
  // A theme made in the customizer applies to every page (it's saved in this browser only)
  // ---------------------------------------------------------------------------------------------
  const theme = load();
  for (const [name, value] of Object.entries(theme)) root.style.setProperty(name, value);

  const headerList = document.querySelector(".docs-header .peak-site-nav > ul:last-child");
  if (Object.keys(theme).length && headerList && document.body.dataset.page !== "customize") {
    const li = document.createElement("li");
    li.innerHTML = '<a class="peak-badge accent docs-custom-theme" href="customize.html">Custom theme</a>';
    headerList.prepend(li);
  }

  // ---------------------------------------------------------------------------------------------
  // The home page's playground: a few inputs that re-theme the page while they move. Nothing is
  // saved until "All inputs in the customizer" takes the values along. Reset goes back to Peak's
  // defaults: it also clears a theme saved in the customizer, all of its inputs.
  // ---------------------------------------------------------------------------------------------
  const playground = document.getElementById("playground");
  if (playground) {
    const inputs = [...playground.querySelectorAll("[data-token]")];
    const code = document.getElementById("playground-css");
    // Start from what the page uses: the defaults, or a theme saved in the customizer
    const start = new Map(
      inputs.map((input) => {
        const raw = getComputedStyle(root).getPropertyValue(input.dataset.token).trim();
        // A length in px (a theme written by hand) becomes rem, the slider's unit
        const value = parseFloat(raw) / (raw.endsWith("px") ? parseFloat(getComputedStyle(root).fontSize) : 1);
        if (!Number.isNaN(value)) input.value = value;
        return [input, input.value];
      }),
    );
    const changed = () => inputs.filter((input) => input.value !== start.get(input));
    const css = (input) => `${input.value}${input.dataset.unit ?? ""}`;
    const render = () => {
      for (const input of inputs) {
        input.closest("label").querySelector("output").textContent = css(input);
        if (input.value === start.get(input) && !(input.dataset.token in theme)) root.style.removeProperty(input.dataset.token);
        else root.style.setProperty(input.dataset.token, css(input));
      }
      const lines = (changed().length ? changed() : inputs.slice(0, 1)).map((input) => `${input.dataset.token}: ${css(input)};`);
      code.textContent = `:root {\n  ${lines.join("\n  ")}\n}`;
    };
    playground.addEventListener("input", render);
    playground.addEventListener("submit", (event) => event.preventDefault());
    playground.addEventListener("reset", (event) => {
      event.preventDefault();
      for (const name of Object.keys(theme)) {
        root.style.removeProperty(name);
        delete theme[name];
      }
      save(theme);
      document.querySelector(".docs-custom-theme")?.closest("li").remove();
      // The defaults are the inputs' value attributes
      for (const input of inputs) {
        input.value = input.defaultValue;
        start.set(input, input.value);
      }
      render();
    });
    // Take the values to the customizer, which keeps them in this browser
    document.getElementById("playground-more")?.addEventListener("click", () => {
      const values = Object.fromEntries(changed().map((input) => [input.dataset.token, css(input)]));
      if (Object.keys(values).length) save({ ...theme, ...values });
    });
    render();
  }

  // ---------------------------------------------------------------------------------------------
  // Customizer
  // ---------------------------------------------------------------------------------------------
  const form = document.getElementById("customizer");
  if (form) {
    const output = document.getElementById("customizer-css");
    const controls = [...form.querySelectorAll("[data-token]")];
    const toggleFor = (control) => form.querySelector(`[data-enables="${control.id}"]`);
    const defaults = new Map(controls.map((c) => [c, c.type === "checkbox" ? c.checked : c.value]));

    const valueOf = (control) => {
      const toggle = toggleFor(control);
      if (toggle && !toggle.checked) return null;
      const { type, unit } = control.dataset;
      if (control.type === "checkbox") return control.checked ? "1" : null;
      if (control.tagName === "SELECT") return control.value === defaults.get(control) ? null : control.value || null;
      if (!toggle && control.value === defaults.get(control)) return null;
      if (type === "length" || type === "time") return `${control.value}${unit}`;
      return control.value;
    };

    const render = () => {
      const current = {};
      for (const control of controls) {
        const value = valueOf(control);
        const name = control.dataset.token;
        if (value === null) root.style.removeProperty(name);
        else {
          root.style.setProperty(name, value);
          current[name] = value;
        }
        const out = control.parentElement.querySelector("output");
        if (out) out.textContent = control.value + (control.dataset.unit || out.dataset.units || "");
      }
      const lines = Object.entries(current).map(([k, v]) => `  ${k}: ${v};`);
      output.textContent = lines.length ? `:root {\n${lines.join("\n")}\n}` : "/* All inputs are at their defaults */";
      save(current);
    };

    // Restore the saved theme into the controls
    for (const control of controls) {
      const value = theme[control.dataset.token];
      const toggle = toggleFor(control);
      if (value === undefined) continue;
      if (toggle) toggle.checked = true;
      if (control.type === "checkbox") control.checked = value === "1";
      else if (control.type === "range") control.value = parseFloat(value);
      else control.value = value;
    }
    // The output shows the unit for sliders whose CSS value has none (degrees)
    for (const out of form.querySelectorAll("output")) out.dataset.units = out.textContent.replace(/^[\d.-]+/, "");

    form.addEventListener("input", render);
    form.addEventListener("change", render);
    form.addEventListener("submit", (event) => event.preventDefault());

    const reset = () => {
      for (const control of controls) {
        if (control.type === "checkbox") control.checked = defaults.get(control);
        else control.value = defaults.get(control);
        const toggle = toggleFor(control);
        if (toggle) toggle.checked = false;
      }
    };
    document.getElementById("customizer-reset")?.addEventListener("click", () => {
      reset();
      render();
    });

    // Presets: a few starting points
    for (const button of document.querySelectorAll("[data-preset]")) {
      button.addEventListener("click", () => {
        const preset = JSON.parse(button.dataset.preset);
        reset();
        for (const control of controls) {
          const value = preset[control.dataset.token];
          const toggle = toggleFor(control);
          if (value === undefined) continue;
          if (toggle) toggle.checked = true;
          if (control.type === "checkbox") control.checked = value === "1";
          else if (control.type === "range") control.value = parseFloat(value);
          else control.value = value;
        }
        render();
      });
    }

    render();
  }
})();
