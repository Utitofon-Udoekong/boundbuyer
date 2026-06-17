use crate::{EvaluatePurchaseInput, EvaluatePurchaseOutput};

#[cfg(target_arch = "wasm32")]
use crate::host::interfaces::logging;

pub fn evaluate_purchase(input: &[u8]) -> Result<Vec<u8>, String> {
    let req: EvaluatePurchaseInput = serde_json::from_slice(input)
        .map_err(|e| format!("evaluate-purchase: bad input: {e}"))?;

    let mut reasons: Vec<String> = Vec::new();
    let spent_usd = req.spent_usd.max(0.0);
    let remaining = (req.max_spend_usd - spent_usd).max(0.0);

    if req.agent_did != req.authorized_agent_did {
        reasons.push(format!(
            "Agent {} is not authorized (expected {}).",
            req.agent_did, req.authorized_agent_did
        ));
    }

    if !req.allowed_categories.contains(&req.purchase_category) {
        reasons.push(format!(
            "Category \"{}\" is outside allowed categories.",
            req.purchase_category
        ));
    }

    if req.purchase_total_usd > remaining {
        reasons.push(format!(
            "Purchase total {:.2} exceeds remaining budget {:.2}.",
            req.purchase_total_usd, remaining
        ));
    }

    if !req.in_stock {
        reasons.push("Selected item is out of stock.".into());
    }

    let approved = reasons.is_empty();
    let updated_spent = if approved {
        spent_usd + req.purchase_total_usd
    } else {
        spent_usd
    };

    if approved {
        #[cfg(target_arch = "wasm32")]
        let _ = logging::info("purchase approved in TEE policy engine");
    } else {
        #[cfg(target_arch = "wasm32")]
        let _ = logging::info("purchase denied in TEE policy engine");
    }

    let output = EvaluatePurchaseOutput {
        decision: if approved {
            "approved".into()
        } else {
            "denied".into()
        },
        reasons,
        remaining_budget_usd: (req.max_spend_usd - updated_spent).max(0.0),
        spent_usd: updated_spent,
    };

    serde_json::to_vec(&output).map_err(|e| e.to_string())
}
