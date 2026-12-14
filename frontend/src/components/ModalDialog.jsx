import { useEffect, useRef } from "react";

let supportsDisplayTransition;

function canTransitionDisplay() {
  if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
  if (!window.CSS?.supports?.("transition-behavior", "allow-discrete") || !document.body) {
    return false;
  }
  const probe = document.createElement("div");
  probe.style.cssText = "transition: display 1s allow-discrete !important; display: block;";
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = "none";
  supportsDisplayTransition = getComputedStyle(probe).display === "block";
  probe.remove();
  return supportsDisplayTransition;
}

function supportsTopLayerExit() {
  return Boolean(window.CSS?.supports?.("overlay", "auto") && canTransitionDisplay());
}

function isPointerOutside(event, dialog) {
  const rect = dialog.getBoundingClientRect();
  return (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  );
}

export default function ModalDialog({
  open,
  onClose,
  closedby = "any",
  className = "",
  ariaLabelledBy,
  ariaLabel,
  children
}) {
  const dialogRef = useRef(null);
  const closingRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      closingRef.current = false;
      dialog.removeAttribute("data-closing");
      if (!dialog.open) {
        dialog.showModal();
      }
      return;
    }

    if (dialog.open && !closingRef.current) {
      closingRef.current = true;
      if (supportsTopLayerExit()) {
        dialog.close();
      } else {
        dialog.setAttribute("data-closing", "");
        const animations = dialog.getAnimations?.({ subtree: true }) || [];
        Promise.race([
          Promise.allSettled(animations.map((animation) => animation.finished)),
          new Promise((resolve) => setTimeout(resolve, 260))
        ]).then(() => {
          dialog.removeAttribute("data-closing");
          if (dialog.open) dialog.close();
        });
      }
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleCancel = (event) => {
      event.preventDefault();
      if (closedby === "none") return;
      onClose?.();
    };

    const handleClose = () => {
      dialog.returnValue = "";
      if (open) onClose?.();
    };

    dialog.addEventListener("cancel", handleCancel);
    dialog.addEventListener("close", handleClose);

    // Light-dismiss fallback for browsers without native closedby support (e.g. Safari)
    let pressedOutside = false;
    const needsLightDismissFallback =
      closedby === "any" && !("closedBy" in HTMLDialogElement.prototype);

    const onPointerDown = (event) => {
      pressedOutside = isPointerOutside(event, dialog);
    };

    const onPointerUp = (event) => {
      if (pressedOutside && isPointerOutside(event, dialog)) {
        onClose?.();
      }
      pressedOutside = false;
    };

    if (needsLightDismissFallback) {
      dialog.addEventListener("pointerdown", onPointerDown);
      dialog.addEventListener("pointerup", onPointerUp);
    }

    return () => {
      dialog.removeEventListener("cancel", handleCancel);
      dialog.removeEventListener("close", handleClose);
      if (needsLightDismissFallback) {
        dialog.removeEventListener("pointerdown", onPointerDown);
        dialog.removeEventListener("pointerup", onPointerUp);
      }
    };
  }, [closedby, onClose, open]);

  return (
    <dialog
      ref={dialogRef}
      className={`native-dialog ${className}`.trim()}
      aria-labelledby={ariaLabelledBy}
      aria-label={ariaLabel}
      {...({ closedby })}
    >
      {open ? children : null}
    </dialog>
  );
}
