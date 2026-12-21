let dialog;
let activeConfirmation;

function ensureDialog() {
  if (dialog) return dialog;

  dialog = document.createElement("dialog");
  dialog.className = "confirmation-dialog";
  dialog.setAttribute("aria-labelledby", "confirmationTitle");
  dialog.setAttribute("aria-describedby", "confirmationMessage");
  dialog.innerHTML = `
    <form method="dialog">
      <p class="eyebrow">PLEASE CONFIRM</p>
      <h2 id="confirmationTitle"></h2>
      <p id="confirmationMessage" class="confirmation-message"></p>
      <div class="confirmation-actions">
        <button class="secondary-button" type="submit" value="cancel">Cancel</button>
        <button class="danger-button" type="submit" value="confirm"></button>
      </div>
    </form>
  `;
  dialog.addEventListener("close", () => {
    activeConfirmation?.(dialog.returnValue === "confirm");
    activeConfirmation = null;
  });
  dialog.addEventListener("cancel", () => {
    dialog.returnValue = "cancel";
  });
  document.body.append(dialog);
  return dialog;
}

export function confirmDestructiveAction({
  title,
  message,
  confirmLabel = "Delete",
}) {
  const element = ensureDialog();
  if (element.open) return Promise.resolve(false);

  element.querySelector("#confirmationTitle").textContent = title;
  element.querySelector("#confirmationMessage").textContent = message;
  element.querySelector(".danger-button").textContent = confirmLabel;
  element.returnValue = "cancel";

  return new Promise((resolve) => {
    activeConfirmation = resolve;
    element.showModal();
    element.querySelector(".secondary-button").focus();
  });
}
