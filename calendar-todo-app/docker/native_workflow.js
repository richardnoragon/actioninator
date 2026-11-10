// Debug-only native acceptance probe, injected only in an isolated verification run.
(async () => {
  if (window.__actioninatorNativeProbe) return;
  window.__actioninatorNativeProbe = true;
  const wait = async (get, description) => {
    const deadline = Date.now() + 8000;
    while (Date.now() < deadline) {
      const result = get();
      if (result) return result;
      await new Promise((resolve) => setTimeout(resolve, 40));
    }
    throw new Error(`Native probe timed out: ${description}`);
  };
  const button = (text, root = document) =>
    Array.from(root?.querySelectorAll("button") || []).find(
      (b) => b.textContent.trim() === text && !b.disabled,
    );
  const set = (element, value) => {
    const prototype =
      element instanceof HTMLSelectElement
        ? HTMLSelectElement.prototype
        : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, "value").set.call(
      element,
      value,
    );
    element.dispatchEvent(
      new Event(element instanceof HTMLSelectElement ? "change" : "input", {
        bubbles: true,
      }),
    );
  };
  const dialog = () => document.querySelector('[role="dialog"]');
  const createProject = async (name) => {
    (await wait(() => button("Create project"), "project action")).click();
    const box = await wait(dialog, "project dialog");
    set(box.querySelector("input"), name);
    (await wait(() => button("Save", box), "project save")).click();
    await wait(
      () => !dialog() && document.querySelector(`[aria-label="${name} board"]`),
      "saved project",
    );
  };
  const card = (project) =>
    document.querySelector(
      `article[aria-label="Native acceptance task, ${project}"]`,
    );
  try {
    await wait(
      () => button("Skip introduction") || button("Create project"),
      "onboarding or task controls",
    );
    const skip = button("Skip introduction");
    if (skip) skip.click();
    await createProject("Probe Alpha");
    await createProject("Probe Beta");
    button("Create task").click();
    const box = await wait(dialog, "task dialog");
    set(box.querySelector("input"), "Native acceptance task");
    (await wait(() => button("Save task", box), "task save")).click();
    const standalone = await wait(
      () => !dialog() && card("Unassigned"),
      "standalone task",
    );
    button("Add to project", standalone).click();
    (
      await wait(() => button("Add membership", dialog()), "initial membership")
    ).click();
    const alpha = await wait(
      () => !dialog() && card("Probe Alpha"),
      "Alpha membership",
    );
    button("Add to project", alpha).click();
    const membership = await wait(dialog, "Beta membership dialog");
    // Destination defaults to the other project; choose a newly mapped status column.
    set(membership.querySelectorAll("select")[1], "new");
    const columnName = await wait(
      () => membership.querySelector("input"),
      "custom column name",
    );
    set(columnName, "Native review");
    set(membership.querySelectorAll("select")[2], "IN_PROGRESS");
    (
      await wait(() => button("Add membership", membership), "Beta save")
    ).click();
    await wait(
      () => card("Probe Beta")?.textContent.includes("In Progress"),
      "Beta independent status",
    );
    const completion = card("Probe Alpha").querySelector(
      'input[type="checkbox"]',
    );
    await wait(() => !completion.disabled, "completion action");
    completion.click();
    await wait(
      () =>
        card("Probe Alpha").querySelector('input[type="checkbox"]').checked &&
        !card("Probe Alpha").querySelector('input[type="checkbox"]').disabled,
      "Alpha completion",
    );
    if (card("Probe Beta").querySelector('input[type="checkbox"]').checked)
      throw new Error("Alpha completion affected Beta");
    (await wait(() => button("Help"), "Help menu")).click();
    (await wait(() => button("Search Help"), "Search Help action")).click();
    const help = await wait(
      () => document.querySelector(".assistance-dialog"),
      "searchable help",
    );
    set(help.querySelector("input"), "backup");
    const articleButton = await wait(
      () =>
        Array.from(help.querySelectorAll("nav button")).find(
          (b) =>
            b.querySelector("strong")?.textContent === "Backups and recovery",
        ),
      "backup help result",
    );
    articleButton.click();
    await wait(
      () =>
        help.querySelector("article h3")?.textContent ===
        "Backups and recovery",
      "local help article",
    );
    button("Close help", help).click();
    await createProject("NATIVE_WORKFLOW_PASS");
  } catch (error) {
    console.error("Native acceptance probe failed", error);
  }
})();
