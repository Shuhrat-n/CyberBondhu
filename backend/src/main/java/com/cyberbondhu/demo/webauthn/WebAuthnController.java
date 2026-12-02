package com.cyberbondhu.demo.webauthn;

import com.cyberbondhu.demo.model.User;
import com.cyberbondhu.demo.repository.UserRepository;
import com.cyberbondhu.demo.scam.TtlCache;
import com.cyberbondhu.demo.security.CurrentUser;
import com.cyberbondhu.demo.security.JwtService;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.yubico.webauthn.*;
import com.yubico.webauthn.data.*;
import com.yubico.webauthn.exception.RegistrationFailedException;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/webauthn")
@RequiredArgsConstructor
public class WebAuthnController {

    private final RelyingParty rp;
    private final WebAuthnCredentialRepository creds;
    private final UserRepository users;
    private final CurrentUser currentUser;
    private final JwtService jwtService;
    private final UserDetailsService userDetailsService;

    private final ObjectMapper mapper = new ObjectMapper();
    private final TtlCache<PublicKeyCredentialCreationOptions> regPending = new TtlCache<>(1000);
    private final TtlCache<AssertionRequest> loginPending = new TtlCache<>(1000);

    // ---------- enrollment (user is logged in) ----------

    @PostMapping("/register/options")
    public ResponseEntity<String> registerOptions(Authentication auth) throws Exception {
        User user = currentUser.get(auth);
        var options = rp.startRegistration(StartRegistrationOptions.builder()
                .user(UserIdentity.builder().name(user.getEmail()).displayName(user.getFullName())
                        .id(WebAuthnCredentialStore.handleFor(user.getId())).build())
                .authenticatorSelection(AuthenticatorSelectionCriteria.builder()
                        .authenticatorAttachment(AuthenticatorAttachment.PLATFORM)   // phone/laptop fingerprint
                        .residentKey(ResidentKeyRequirement.PREFERRED)
                        .userVerification(UserVerificationRequirement.REQUIRED).build())
                .build());
        regPending.put(user.getEmail(), options, Duration.ofMinutes(5));
        return json(options.toCredentialsCreateJson());
    }

    @PostMapping("/register/verify")
    public Map<String, String> registerVerify(@RequestBody Map<String, Object> body, Authentication auth) {
        User user = currentUser.get(auth);
        var pending = regPending.get(user.getEmail())
                .orElseThrow(() -> bad("Setup expired, please try again"));
        regPending.remove(user.getEmail());

        String wrapped = body.get("wrappedVaultKey") instanceof String s ? s : null;
        if (wrapped == null || wrapped.isBlank() || wrapped.length() > 4000) {
            throw bad("wrappedVaultKey is required");
        }
        String wrappedPassword = body.get("wrappedVaultKeyPassword") instanceof String s ? s : null;
        if (wrappedPassword != null && wrappedPassword.length() > 5000) {
            throw bad("wrappedVaultKeyPassword is too long");
        }

        try {
            String credJson = mapper.writeValueAsString(body.get("credential"));
            var response = PublicKeyCredential.parseRegistrationResponseJson(credJson);
            RegistrationResult result = rp.finishRegistration(FinishRegistrationOptions.builder()
                    .request(pending).response(response).build());

            WebAuthnCredential c = new WebAuthnCredential();
            c.setUserId(user.getId());
            c.setCredentialId(result.getKeyId().getId().getBase64Url());
            c.setPublicKey(result.getPublicKeyCose().getBase64Url());
            c.setSignCount(result.getSignatureCount());
            c.setWrappedVaultKey(wrapped);
            c.setWrappedVaultKeyPassword(wrappedPassword);
            creds.save(c);
            return Map.of("status", "enrolled");
        } catch (Exception e) {
            throw bad("Fingerprint setup could not be verified");
        }
    }

    // credential ids + wrapped keys, for unlocking the vault in the browser
    public record CredentialInfo(
            String credentialId,
            String wrappedVaultKey,
            String wrappedVaultKeyPassword) {}

    @GetMapping("/credentials")
    public List<CredentialInfo> credentials(Authentication auth) {
        return creds.findByUserId(currentUser.id(auth)).stream()
                .map(c -> new CredentialInfo(
                        c.getCredentialId(),
                        c.getWrappedVaultKey(),
                        c.getWrappedVaultKeyPassword()))
                .toList();
    }

    // Save a password-wrapped copy of the same vault key for recovery.
    // The master password is never sent to the server; only the encrypted key is stored.
    @PostMapping("/password-wrap")
    public Map<String, String> savePasswordWrap(
            @RequestBody Map<String, String> body,
            Authentication auth) {
        String wrapped = body.get("wrappedVaultKeyPassword");
        if (wrapped == null || wrapped.isBlank() || wrapped.length() > 5000) {
            throw bad("wrappedVaultKeyPassword is required");
        }

        Long userId = currentUser.id(auth);
        List<WebAuthnCredential> userCredentials = creds.findByUserId(userId);
        if (userCredentials.isEmpty()) {
            throw bad("Set up biometric unlock before adding a password fallback");
        }

        userCredentials.forEach(c -> c.setWrappedVaultKeyPassword(wrapped));
        creds.saveAll(userCredentials);
        return Map.of("status", "password-fallback-saved");
    }

    // ---------- fingerprint login (public endpoints) ----------

    @PostMapping("/login/options")
    public ResponseEntity<String> loginOptions(@RequestBody Map<String, String> body) throws Exception {
        String email = body.get("email") == null ? "" : body.get("email").trim().toLowerCase();
        var user = users.findByEmail(email);
        if (user.isEmpty() || creds.findByUserId(user.get().getId()).isEmpty()) {
            throw bad("Fingerprint login is not set up for this account");
        }
        AssertionRequest req = rp.startAssertion(StartAssertionOptions.builder()
                .username(email).userVerification(UserVerificationRequirement.REQUIRED).build());
        String id = UUID.randomUUID().toString();
        loginPending.put(id, req, Duration.ofMinutes(5));
        return json("{\"requestId\":\"" + id + "\",\"options\":" + req.toCredentialsGetJson() + "}");
    }

    @PostMapping("/login/verify")
    public Map<String, String> loginVerify(@RequestBody Map<String, Object> body) {
        String id = String.valueOf(body.get("requestId"));
        AssertionRequest req = loginPending.get(id).orElseThrow(() -> bad("Login expired, please try again"));
        loginPending.remove(id);
        try {
            String credJson = mapper.writeValueAsString(body.get("credential"));
            var response = PublicKeyCredential.parseAssertionResponseJson(credJson);
            AssertionResult result = rp.finishAssertion(FinishAssertionOptions.builder()
                    .request(req).response(response).build());
            if (!result.isSuccess()) throw bad("Fingerprint not recognised");

            creds.findByCredentialId(result.getCredential().getCredentialId().getBase64Url())
                    .ifPresent(c -> { c.setSignCount(result.getSignatureCount()); creds.save(c); });

            UserDetails ud = userDetailsService.loadUserByUsername(result.getUsername());
            return Map.of("token", jwtService.generateToken(ud));
        } catch (ResponseStatusException e) {
            throw e;
        } catch (Exception e) {
            throw bad("Fingerprint not recognised");
        }
    }

    private static ResponseEntity<String> json(String s) {
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_JSON).body(s);
    }
    private static ResponseStatusException bad(String m) { return new ResponseStatusException(HttpStatus.BAD_REQUEST, m); }
}