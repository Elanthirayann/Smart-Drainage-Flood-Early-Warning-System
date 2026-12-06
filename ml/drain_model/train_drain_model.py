"""Module 2: Drain Blockage Detector — MobileNetV2 Transfer Learning Trainer (CPU)."""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix
import torch
import torch.nn as nn
from torch.utils.data import DataLoader, Subset
from torchvision import datasets, models, transforms

from ml.drain_model.generate_drain_images import generate_dataset
from ml.drain_model.gradcam import IMAGENET_MEAN, IMAGENET_STD

ROOT_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT_DIR / "data" / "drain_images"
MODELS_DIR = ROOT_DIR / "models"

CLASS_LABELS = ["Clean", "Partially Blocked", "Blocked / Overflowing"]
FOLDER_TO_DISPLAY = {
    "clean": "Clean",
    "partial": "Partially Blocked",
    "blocked": "Blocked / Overflowing",
}


def build_mobilenetv2(num_classes: int = 3) -> nn.Module:
    """Load ImageNet-pretrained MobileNetV2, freeze backbone, add Dropout(0.3) + Linear head."""
    weights = models.MobileNet_V2_Weights.DEFAULT
    model = models.mobilenet_v2(weights=weights)
    for param in model.features.parameters():
        param.requires_grad = False
    in_features = model.classifier[1].in_features
    model.classifier = nn.Sequential(
        nn.Dropout(p=0.3),
        nn.Linear(in_features, num_classes),
    )
    return model


def train_drain_classifier(epochs: int = 8, batch_size: int = 16, lr: float = 1e-3) -> dict:
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    generate_dataset(per_class=90)

    train_tf = transforms.Compose(
        [
            transforms.Resize((224, 224)),
            transforms.RandomHorizontalFlip(),
            transforms.RandomRotation(15),
            transforms.ColorJitter(brightness=0.2, contrast=0.2),
            transforms.ToTensor(),
            transforms.Normalize(mean=IMAGENET_MEAN, std=IMAGENET_STD),
        ]
    )
    eval_tf = transforms.Compose(
        [
            transforms.Resize((224, 224)),
            transforms.ToTensor(),
            transforms.Normalize(mean=IMAGENET_MEAN, std=IMAGENET_STD),
        ]
    )

    full_train_ds = datasets.ImageFolder(DATA_DIR, transform=train_tf)
    full_eval_ds = datasets.ImageFolder(DATA_DIR, transform=eval_tf)
    idx_to_display = [FOLDER_TO_DISPLAY.get(c, c) for c in full_train_ds.classes]

    n_total = len(full_train_ds)
    rng = np.random.default_rng(42)
    indices = rng.permutation(n_total)
    split = int(0.8 * n_total)
    train_idx, val_idx = indices[:split].tolist(), indices[split:].tolist()

    train_loader = DataLoader(Subset(full_train_ds, train_idx), batch_size=batch_size, shuffle=True)
    val_loader = DataLoader(Subset(full_eval_ds, val_idx), batch_size=batch_size, shuffle=False)

    device = torch.device("cpu")
    model = build_mobilenetv2(num_classes=len(full_train_ds.classes)).to(device)
    criterion = nn.CrossEntropyLoss()
    optimizer = torch.optim.Adam(model.classifier.parameters(), lr=lr)

    best_acc = 0.0
    best_state = None

    for epoch in range(1, epochs + 1):
        model.train()
        running_loss = 0.0
        for imgs, labels in train_loader:
            imgs, labels = imgs.to(device), labels.to(device)
            optimizer.zero_grad()
            out = model(imgs)
            loss = criterion(out, labels)
            loss.backward()
            optimizer.step()
            running_loss += loss.item() * imgs.size(0)

        model.eval()
        val_preds, val_targets = [], []
        with torch.no_grad():
            for imgs, labels in val_loader:
                out = model(imgs.to(device))
                preds = torch.argmax(out, dim=1).cpu().numpy()
                val_preds.extend(preds.tolist())
                val_targets.extend(labels.numpy().tolist())

        val_acc = accuracy_score(val_targets, val_preds)
        avg_loss = running_loss / max(len(train_idx), 1)
        print(f"[Module 2] Epoch {epoch}/{epochs} | loss={avg_loss:.4f} | val_acc={val_acc:.4f}")
        if val_acc >= best_acc:
            best_acc = val_acc
            best_state = {k: v.cpu().clone() for k, v in model.state_dict().items()}

    if best_state is not None:
        model.load_state_dict(best_state)

    # Final validation evaluation
    model.eval()
    val_preds, val_targets = [], []
    with torch.no_grad():
        for imgs, labels in val_loader:
            out = model(imgs.to(device))
            preds = torch.argmax(out, dim=1).cpu().numpy()
            val_preds.extend(preds.tolist())
            val_targets.extend(labels.numpy().tolist())

    cm = confusion_matrix(val_targets, val_preds, labels=list(range(len(idx_to_display)))).tolist()
    report = classification_report(
        val_targets, val_preds, target_names=idx_to_display, output_dict=True, zero_division=0
    )

    torch.save(
        {
            "state_dict": model.state_dict(),
            "classes": idx_to_display,
            "folder_classes": full_train_ds.classes,
        },
        MODELS_DIR / "drain_mobilenetv2.pt",
    )

    metrics = {
        "architecture": "MobileNetV2 (ImageNet Transfer Learning)",
        "total_images": n_total,
        "train_images": len(train_idx),
        "val_images": len(val_idx),
        "epochs": epochs,
        "accuracy": round(float(accuracy_score(val_targets, val_preds)), 4),
        "classes": idx_to_display,
        "confusion_matrix": cm,
        "per_class": {
            cls: {
                "precision": round(float(report[cls]["precision"]), 4),
                "recall": round(float(report[cls]["recall"]), 4),
                "f1": round(float(report[cls]["f1-score"]), 4),
            }
            for cls in idx_to_display
        },
    }

    with open(MODELS_DIR / "drain_metrics.json", "w", encoding="utf-8") as f:
        json.dump(metrics, f, indent=2)

    print(f"[Module 2] Saved MobileNetV2 model | Val Accuracy={metrics['accuracy']:.4f}")
    return metrics


if __name__ == "__main__":
    train_drain_classifier()
