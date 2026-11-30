package com.cyberbondhu.demo.webauthn;

import com.yubico.webauthn.RelyingParty;
import com.yubico.webauthn.data.RelyingPartyIdentity;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.Set;
@Configuration
public class WebAuthnConfig {
    @Bean
    RelyingParty relyingParty(WebAuthnCredentialStore store,
                              @Value("${webauthn.rp-id}") String rpId,
                              @Value("${webauthn.origins}") Set<String> origins) {
        return RelyingParty.builder()
                .identity(RelyingPartyIdentity.builder().id(rpId).name("CyberBondhu").build())
                .credentialRepository(store)
                .origins(origins)
                //.allowUnrequestedExtensions(true)   // the browser adds the PRF extension itself
                .build();
    }
}