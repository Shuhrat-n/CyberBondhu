package com.cyberbondhu.demo.scam;

import java.util.List;

public record ScamCheckResponse(
        RiskLevel riskLevel,
        int score,
        List<String> explanations,
        List<String> flaggedPhrases,
        boolean verified,
        String source 
) {
    // This constructor keeps ScamRuleEngine compiling
    public ScamCheckResponse(RiskLevel riskLevel, int score,
                             List<String> explanations, List<String> flaggedPhrases) {
        this(riskLevel, score, explanations, flaggedPhrases, false, "RULES_ONLY");
    }
}