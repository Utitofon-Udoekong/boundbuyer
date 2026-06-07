use crate::{EvaluatePurchaseInput, EvaluatePurchaseOutput};

const SPEND_MAP: &str = "spend";

fn spend_key(delegation_id: &str) -> String {
    format!("spent:{delegation_id}")
}

#[cfg(target_arch = "wasm32")]
use crate::host::interfaces::{kv_store, logging};

fn read_spent_usd(delegation_id: &str) -> Result<f64, String> {
    let key = spend_key(delegation_id);

    #[cfg(target_arch = "wasm32")]
    {
        match kv_store::get(SPEND_MAP, key.as_bytes()) {
            Ok(Some(bytes)) => {
                let value = String::from_utf8(bytes)
                    .map_err(|_| "invalid spent encoding".to_string())?;
                value
                    .parse::<f64>()
                    .map_err(|_| "invalid spent value".to_string())
            }
            Ok(None) => Ok(0.0),
            Err(err) => Err(format!("kv read failed: {err}")),
        }
    }

    #[cfg(not(target_arch = "wasm32"))]
    {
        let _ = key;
        Ok(0.0)
    }
}

fn write_spent_usd(delegation_id: &str, spent: f64) -> Result<(), String> {
    let key = spend_key(delegation_id);
    let value = format!("{spent:.2}");

    #[cfg(target_arch = "wasm32")]
    {
        kv_store::put(SPEND_MAP, key.as_bytes(), value.as_bytes())
            .map_err(|err| format!("kv write failed: {err}"))
    }

    #[cfg(not(target_arch = "wasm32"))]
    {
        let _ = (key, value);
        Ok(())
    }
}

pub fn evaluate_purchase(input: &[u8]) -> Result<Vec<u8>, String> {
    let req: EvaluatePurchaseInput = serde_json::from_slice(input)
        .map_err(|e| format!("evaluate-purchase: bad input: {e}"))?;

    let mut reasons: Vec<String> = Vec::new();
    let spent_usd = read_spent_usd(&req.delegation_id)?;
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
    let mut updated_spent = spent_usd;

    if approved {
        updated_spent = spent_usd + req.purchase_total_usd;
        write_spent_usd(&req.delegation_id, updated_spent)?;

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
