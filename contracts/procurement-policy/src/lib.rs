#![cfg_attr(not(target_arch = "wasm32"), allow(dead_code))]

extern crate alloc;

use serde::{Deserialize, Serialize};

wit_bindgen::generate!({
    world: "contract",
    path: "wit",
    additional_derives: [
        serde::Deserialize,
        serde::Serialize,
    ],
    generate_all,
});

mod policy;

pub const CONTRACT_VERSION: &str = "0.1.2";

struct Component;

#[cfg(target_arch = "wasm32")]
impl exports::acme::procurement_policy::contracts::Guest for Component {
    fn evaluate_purchase(
        req: exports::acme::procurement_policy::contracts::GenericInput,
    ) -> Result<alloc::vec::Vec<u8>, alloc::string::String> {
        let input = req.input.ok_or("evaluate-purchase: missing input")?;
        policy::evaluate_purchase(&input)
    }
}

#[cfg(target_arch = "wasm32")]
export!(Component);

#[derive(Debug, Deserialize)]
pub struct EvaluatePurchaseInput {
    pub delegation_id: String,
    pub max_spend_usd: f64,
    pub spent_usd: f64,
    pub allowed_categories: Vec<String>,
    pub purchase_category: String,
    pub purchase_total_usd: f64,
    pub agent_did: String,
    pub authorized_agent_did: String,
    pub in_stock: bool,
}

#[derive(Debug, Serialize)]
pub struct EvaluatePurchaseOutput {
    pub decision: String,
    pub reasons: Vec<String>,
    pub remaining_budget_usd: f64,
    pub spent_usd: f64,
}
