"""Grad-CAM visual explainability helper for MobileNetV2 Drain Blockage Detector."""

from __future__ import annotations

import base64
import io

import cv2
import numpy as np
from PIL import Image
import torch
import torch.nn.functional as F
from torchvision import transforms

IMAGENET_MEAN = [0.485, 0.456, 0.406]
IMAGENET_STD = [0.229, 0.224, 0.225]

EVAL_TRANSFORM = transforms.Compose(
    [
        transforms.Resize((224, 224)),
        transforms.ToTensor(),
        transforms.Normalize(mean=IMAGENET_MEAN, std=IMAGENET_STD),
    ]
)


def predict_with_gradcam(
    model: torch.nn.Module,
    image: Image.Image,
    class_names: list[str],
    device: torch.device | str = "cpu",
) -> dict:
    """Run MobileNetV2 inference and generate a Grad-CAM overlay PNG (base64)."""
    model.eval()
    rgb_img = image.convert("RGB")
    resized_pil = rgb_img.resize((224, 224))
    input_tensor = EVAL_TRANSFORM(rgb_img).unsqueeze(0).to(device).requires_grad_(True)

    activations: list[torch.Tensor] = []
    gradients: list[torch.Tensor] = []

    target_layer = model.features[-1]

    def fwd_hook(_module, _inp, out):
        activations.append(out.detach())
        out.register_hook(lambda g: gradients.append(g.detach()))

    h_fwd = target_layer.register_forward_hook(fwd_hook)

    try:
        logits = model(input_tensor)
        probs = F.softmax(logits, dim=1)[0]
        pred_idx = int(torch.argmax(probs).item())
        confidence = float(probs[pred_idx].item())

        model.zero_grad()
        logits[0, pred_idx].backward()

        act = activations[0][0]  # (C, H, W)
        grad = gradients[0][0]   # (C, H, W)
        weights = grad.mean(dim=(1, 2))  # (C,)

        cam = torch.zeros(act.shape[1:], dtype=torch.float32, device=act.device)
        for c, w in enumerate(weights):
            cam += w * act[c]

        cam = F.relu(cam).cpu().numpy()
        if cam.max() > 0:
            cam = (cam - cam.min()) / (cam.max() - cam.min() + 1e-8)
        cam_resized = cv2.resize(cam, (224, 224))
        heatmap_bgr = cv2.applyColorMap(np.uint8(255 * cam_resized), cv2.COLORMAP_JET)
        heatmap_rgb = cv2.cvtColor(heatmap_bgr, cv2.COLOR_BGR2RGB)

        orig_np = np.array(resized_pil, dtype=np.float32)
        overlay = np.clip(0.58 * orig_np + 0.42 * heatmap_rgb.astype(np.float32), 0, 255).astype(np.uint8)

        buf = io.BytesIO()
        Image.fromarray(overlay).save(buf, format="PNG")
        gradcam_b64 = base64.b64encode(buf.getvalue()).decode("ascii")
    finally:
        h_fwd.remove()

    prob_map = {name: round(float(probs[i].item()), 4) for i, name in enumerate(class_names)}
    return {
        "predicted_class": class_names[pred_idx],
        "confidence": round(confidence, 4),
        "probabilities": prob_map,
        "gradcam_base64": f"data:image/png;base64,{gradcam_b64}",
    }
