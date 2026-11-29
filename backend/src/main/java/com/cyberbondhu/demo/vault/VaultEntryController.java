package com.cyberbondhu.demo.vault;

import com.cyberbondhu.demo.security.CurrentUser;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.Comparator;
import java.util.List;

@RestController
@RequestMapping("/api/vault")
public class VaultEntryController {

    private static final int MAX_SITE_NAME = 100, MAX_SITE_URL = 500, MAX_USERNAME = 255,
            MAX_IV = 32, MAX_SALT = 64, MAX_ENCRYPTED_PASSWORD = 20000;

    private final VaultEntryRepository repo;
    private final CurrentUser currentUser;

    public VaultEntryController(VaultEntryRepository repo, CurrentUser currentUser) {
        this.repo = repo;
        this.currentUser = currentUser;
    }

    @PostMapping
    public ResponseEntity<VaultEntryResponse> create(@RequestBody VaultEntryRequest req, Authentication auth) {
        VaultEntry entry = new VaultEntry();
        entry.setUserId(currentUser.id(auth));          // always from the token
        apply(entry, req);
        return ResponseEntity.status(HttpStatus.CREATED).body(VaultEntryResponse.from(repo.save(entry)));
    }

    @GetMapping
    public List<VaultEntryResponse> list(Authentication auth) {
        return repo.findByUserId(currentUser.id(auth)).stream()
                .sorted(Comparator.comparing(VaultEntry::getSiteName, String.CASE_INSENSITIVE_ORDER))
                .map(VaultEntryResponse::from).toList();
    }

    @GetMapping("/{entryId}")
    public VaultEntryResponse getOne(@PathVariable Integer entryId, Authentication auth) {
        return VaultEntryResponse.from(findOwned(entryId, currentUser.id(auth)));
    }

    @PutMapping("/{entryId}")
    public VaultEntryResponse update(@PathVariable Integer entryId, @RequestBody VaultEntryRequest req,
                                     Authentication auth) {
        VaultEntry entry = findOwned(entryId, currentUser.id(auth));
        apply(entry, req);
        return VaultEntryResponse.from(repo.save(entry));
    }

    @DeleteMapping("/{entryId}")
    public ResponseEntity<Void> delete(@PathVariable Integer entryId, Authentication auth) {
        repo.delete(findOwned(entryId, currentUser.id(auth)));
        return ResponseEntity.noContent().build();
    }

    private VaultEntry findOwned(Integer entryId, Long userId) {
        // 404 (not 403) so other users' entry IDs are not revealed
        return repo.findByEntryIdAndUserId(entryId, userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Vault entry not found"));
    }

    private void apply(VaultEntry entry, VaultEntryRequest req) {
        String siteName = trim(req.siteName()), siteUrl = trim(req.siteUrl()),
               username = trim(req.accountUsername()), enc = trim(req.encryptedPassword()),
               salt = trim(req.salt()), iv = trim(req.iv());

        if (isBlank(siteName) || isBlank(siteUrl) || isBlank(username) || isBlank(enc) || isBlank(iv)) {
            throw bad("siteName, siteUrl, accountUsername, encryptedPassword and iv are required");
        }
        if (siteName.length() > MAX_SITE_NAME) throw bad("siteName is too long");
        if (siteUrl.length() > MAX_SITE_URL) throw bad("siteUrl is too long");
        if (username.length() > MAX_USERNAME) throw bad("accountUsername is too long");
        if (salt != null && salt.length() > MAX_SALT) throw bad("salt is too long");
        if (iv.length() > MAX_IV) throw bad("iv is too long");
        if (enc.length() > MAX_ENCRYPTED_PASSWORD) throw bad("encryptedPassword is too long");

        entry.setSiteName(siteName);
        entry.setSiteUrl(siteUrl);
        entry.setAccountUsername(username);
        entry.setEncryptedPassword(enc);
        entry.setSalt(isBlank(salt) ? null : salt);
        entry.setIv(iv);
    }

    private ResponseStatusException bad(String m) { return new ResponseStatusException(HttpStatus.BAD_REQUEST, m); }
    private String trim(String v) { return v == null ? null : v.trim(); }
    private boolean isBlank(String v) { return v == null || v.isBlank(); }
}