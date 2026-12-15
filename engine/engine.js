/* @ts-self-types="./engine.d.ts" */

export class WasmGame {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        WasmGameFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_wasmgame_free(ptr, 0);
    }
    /**
     * Add a specific card by name to a player's hand.
     * @param {number} player_index
     * @param {string} card_name
     * @returns {bigint}
     */
    addCardToHand(player_index, card_name) {
        const ptr0 = passStringToWasm0(card_name, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wasmgame_addCardToHand(this.__wbg_ptr, player_index, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return BigInt.asUintN(64, ret[0]);
    }
    /**
     * Add a specific card by name to a player's zone.
     *
     * When `skip_triggers` is true the card is placed directly without
     * processing ETB or other zone-change triggers.
     * @param {number} player_index
     * @param {string} card_name
     * @param {string} zone_name
     * @param {boolean} skip_triggers
     * @returns {bigint}
     */
    addCardToZone(player_index, card_name, zone_name, skip_triggers) {
        const ptr0 = passStringToWasm0(card_name, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(zone_name, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.wasmgame_addCardToZone(this.__wbg_ptr, player_index, ptr0, len0, ptr1, len1, skip_triggers);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return BigInt.asUintN(64, ret[0]);
    }
    /**
     * Add many cards to player zones and recompute UI state once.
     * @param {any} cards_js
     * @returns {any}
     */
    addCardsToZones(cards_js) {
        const ret = wasm.wasmgame_addCardsToZones(this.__wbg_ptr, cards_js);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Add a signed life delta (negative = damage, positive = gain).
     * @param {number} player_index
     * @param {number} delta
     */
    addLifeDelta(player_index, delta) {
        const ret = wasm.wasmgame_addLifeDelta(this.__wbg_ptr, player_index, delta);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Explicit fixture editing; executable effects remain owned by the runtime.
     * @param {bigint} object_id
     * @param {string} kind
     * @param {number} amount
     */
    addObjectCountersForSetup(object_id, kind, amount) {
        const ptr0 = passStringToWasm0(kind, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wasmgame_addObjectCountersForSetup(this.__wbg_ptr, object_id, ptr0, len0, amount);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Advance to next phase (or next turn if ending phase).
     * Resets the TurnRunner so it picks up from the new game state.
     */
    advancePhase() {
        const ret = wasm.wasmgame_advancePhase(this.__wbg_ptr);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * @param {any} input
     * @returns {any}
     */
    applyVerifiedHiddenLibraryShuffle(input) {
        const ret = wasm.wasmgame_applyVerifiedHiddenLibraryShuffle(this.__wbg_ptr, input);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Return locally-known card name suggestions from the generated registry.
     * @param {string} query
     * @param {number | null} [limit]
     * @returns {any}
     */
    autocompleteCardNames(query, limit) {
        const ptr0 = passStringToWasm0(query, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wasmgame_autocompleteCardNames(this.__wbg_ptr, ptr0, len0, isLikeNone(limit) ? Number.MAX_SAFE_INTEGER : (limit) >>> 0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @param {string} token
     * @param {bigint} object_id
     * @param {number | null} [ability]
     */
    beginInspectorAnalysis(token, object_id, ability) {
        const ptr0 = passStringToWasm0(token, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.wasmgame_beginInspectorAnalysis(this.__wbg_ptr, ptr0, len0, object_id, isLikeNone(ability) ? Number.MAX_SAFE_INTEGER : (ability) >>> 0);
    }
    /**
     * @param {string} token
     * @returns {boolean}
     */
    beginPaymentAnalysis(token) {
        const ptr0 = passStringToWasm0(token, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wasmgame_beginPaymentAnalysis(this.__wbg_ptr, ptr0, len0);
        return ret !== 0;
    }
    /**
     * @param {string} token
     * @returns {boolean}
     */
    beginPriorityAnalysis(token) {
        const ptr0 = passStringToWasm0(token, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wasmgame_beginPriorityAnalysis(this.__wbg_ptr, ptr0, len0);
        return ret !== 0;
    }
    /**
     * Decline a resolution payment, or cancel the current pending action chain.
     *
     * Rollback preference:
     * 1. The active user-action checkpoint (start of this spell/ability chain).
     * 2. The active replay-action checkpoint (for speculative nested prompts).
     * 3. The priority-epoch checkpoint (start of this priority round).
     *
     * This mirrors "take back this action chain" behavior first, while still
     * preserving the broader epoch rollback as a fallback.
     * @returns {any}
     */
    cancelDecision() {
        const ret = wasm.wasmgame_cancelDecision(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    cancelPaymentAnalysis() {
        wasm.wasmgame_cancelPaymentAnalysis(this.__wbg_ptr);
    }
    cancelPriorityAnalysis() {
        wasm.wasmgame_cancelPriorityAnalysis(this.__wbg_ptr);
    }
    /**
     * @param {string} card_name
     * @param {string | null} [error_message]
     * @returns {any}
     */
    cardLoadDiagnostics(card_name, error_message) {
        const ptr0 = passStringToWasm0(card_name, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        var ptr1 = isLikeNone(error_message) ? 0 : passStringToWasm0(error_message, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        var len1 = WASM_VECTOR_LEN;
        const ret = wasm.wasmgame_cardLoadDiagnostics(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Get the count of scored cards meeting the current threshold.
     * @returns {number}
     */
    cardsMeetingThreshold() {
        const ret = wasm.wasmgame_cardsMeetingThreshold(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * Remove one owner's cards from a fixture zone without resolving effects.
     * @param {number} player_index
     * @param {string} zone_name
     */
    clearPlayerZoneForSetup(player_index, zone_name) {
        const ptr0 = passStringToWasm0(zone_name, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wasmgame_clearPlayerZoneForSetup(this.__wbg_ptr, player_index, ptr0, len0);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Return the rules-defined chooser for a creature's combat-damage division.
     * @param {bigint} source_id
     * @returns {number | undefined}
     */
    combatDamageAssignmentPlayer(source_id) {
        const ret = wasm.wasmgame_combatDamageAssignmentPlayer(this.__wbg_ptr, source_id);
        return ret === 0xFFFFFF ? undefined : ret;
    }
    /**
     * Copy a retained branch into the visible runtime, preserving the branch.
     * @param {number} handle
     * @returns {any}
     */
    copyRuntimeSavepoint(handle) {
        const ret = wasm.wasmgame_copyRuntimeSavepoint(this.__wbg_ptr, handle);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @param {any} payload_js
     * @returns {bigint}
     */
    createCustomCard(payload_js) {
        const ret = wasm.wasmgame_createCustomCard(this.__wbg_ptr, payload_js);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return BigInt.asUintN(64, ret[0]);
    }
    /**
     * @returns {number}
     */
    createRuntimeSavepoint() {
        const ret = wasm.wasmgame_createRuntimeSavepoint(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return ret[0] >>> 0;
    }
    /**
     * Decklist entries whose circled-color note does not fit their card: a
     * card that circles colors as its owner builds the deck ("Cryptic Spires
     * ({W}{B})") needs exactly that many, and no other card takes a note.
     * Unknown names are not reported here; card loading reports them.
     * @param {any} names
     * @returns {any}
     */
    deckColorNoteIssues(names) {
        const ret = wasm.wasmgame_deckColorNoteIssues(this.__wbg_ptr, names);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Apply a player command for the currently pending decision.
     * @param {any} command
     * @returns {any}
     */
    dispatch(command) {
        const ret = wasm.wasmgame_dispatch(this.__wbg_ptr, command);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * `dispatch` for a caller that only reads the result to keep automating
     * (auto-passing priority, default declarations). Game effects are
     * identical; a deferred priority decision stays pass-only instead of
     * computing the presentation menu, and the snapshot is not cached.
     * @param {any} command
     * @returns {any}
     */
    dispatchForAutomation(command) {
        const ret = wasm.wasmgame_dispatchForAutomation(this.__wbg_ptr, command);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Draw one card for a player.
     * @param {number} player_index
     * @returns {number}
     */
    drawCard(player_index) {
        const ret = wasm.wasmgame_drawCard(this.__wbg_ptr, player_index);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return ret[0] >>> 0;
    }
    /**
     * Draw opening hands for all players.
     * @param {number} cards_per_player
     */
    drawOpeningHands(cards_per_player) {
        const ret = wasm.wasmgame_drawOpeningHands(this.__wbg_ptr, cards_per_player);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Deferred claims about `player_index`'s hidden cards that only its
     * end-of-match disclosure can settle. `claimSubjects` and
     * `libraryAnchors` are public facts (identical on every peer);
     * `obligations` counts the shared ledger's pending entries about the
     * player's cards (identical on every peer). A player with any of them
     * must deliver a verified disclosure; withholding it is a verdict
     * against that player.
     * @param {number} player_index
     * @returns {any}
     */
    endOfMatchDisclosureObligations(player_index) {
        const ret = wasm.wasmgame_endOfMatchDisclosureObligations(this.__wbg_ptr, player_index);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * The hidden cards `player_index` must open publicly at the end of the
     * match (end-of-match disclosure), as `public_open` requirements.
     *
     * Every hidden-tracked card the player owns in its hand, and every
     * face-down spell or permanent it owns (including those snapshotted when
     * it left the game, CR 800.4a): the cards that may carry pending
     * deferred claims (face-down cast kinds, "did not match" answers to
     * forced filtered reveals). Of its library only the anchors are included:
     * the durable ziffle ciphertexts of claimed cards that entered it (see
     * `HiddenLibraryAnchor`), requested by public position with no object id.
     * The set is derived from public facts only, so it is identical on every
     * peer; the owner's engine additionally fills in the card names it knows.
     * @param {number} player_index
     * @returns {any}
     */
    endOfMatchDisclosureRequirements(player_index) {
        const ret = wasm.wasmgame_endOfMatchDisclosureRequirements(this.__wbg_ptr, player_index);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Move directly into an inserted combat phase without rebuilding from a sync checkpoint.
     */
    enterAdditionalCombatPhase() {
        const ret = wasm.wasmgame_enterAdditionalCombatPhase(this.__wbg_ptr);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Switch between two lossless runtime branches without copying the game.
     * The handle retains the previously active branch and remains reusable.
     * @param {number} handle
     */
    exchangeRuntimeSavepoint(handle) {
        const ret = wasm.wasmgame_exchangeRuntimeSavepoint(this.__wbg_ptr, handle);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * @param {bigint} object_id
     * @returns {any}
     */
    exportHiddenCardOpening(object_id) {
        const ret = wasm.wasmgame_exportHiddenCardOpening(this.__wbg_ptr, object_id);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Capture the exact request separately from the checkpoint: checkpoints do
     * not retain the pending payment decision. This is read-only UI analysis.
     * @param {string} request_hash
     * @param {string} plan_id
     * @returns {string}
     */
    exportManaPaymentOptionsRequest(request_hash, plan_id) {
        let deferred4_0;
        let deferred4_1;
        try {
            const ptr0 = passStringToWasm0(request_hash, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len0 = WASM_VECTOR_LEN;
            const ptr1 = passStringToWasm0(plan_id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len1 = WASM_VECTOR_LEN;
            const ret = wasm.wasmgame_exportManaPaymentOptionsRequest(this.__wbg_ptr, ptr0, len0, ptr1, len1);
            var ptr3 = ret[0];
            var len3 = ret[1];
            if (ret[3]) {
                ptr3 = 0; len3 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred4_0 = ptr3;
            deferred4_1 = len3;
            return getStringFromWasm0(ptr3, len3);
        } finally {
            wasm.__wbindgen_free(deferred4_0, deferred4_1, 1);
        }
    }
    /**
     * Export a redacted checkpoint suitable for peer audit logs.
     * @returns {any}
     */
    exportPublicAuditCheckpoint() {
        const ret = wasm.wasmgame_exportPublicAuditCheckpoint(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Finish a puzzle import after all requested zones have been populated.
     */
    finishPuzzleSetup() {
        const ret = wasm.wasmgame_finishPuzzleSetup(this.__wbg_ptr);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Queue the physical face of the next coin flip in a deterministic fixture.
     * @param {boolean} heads
     */
    forceNextCoinFlip(heads) {
        wasm.wasmgame_forceNextCoinFlip(this.__wbg_ptr, heads);
    }
    /**
     * Queue a forced die result for deterministic test harness scenarios.
     * @param {number} result
     */
    forceNextDieRoll(result) {
        wasm.wasmgame_forceNextDieRoll(this.__wbg_ptr, result);
    }
    /**
     * Turn a face-down permanent face up without going through priority action
     * enumeration. Ported tests use this when the UI has not exposed the
     * special action because mana was supplied out of band.
     * @param {number} player_index
     * @param {bigint} object_id
     */
    forceTurnFaceUp(player_index, object_id) {
        const ret = wasm.wasmgame_forceTurnFaceUp(this.__wbg_ptr, player_index, object_id);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Mark a player as having forfeited the match.
     * @param {number} player_index
     * @returns {any}
     */
    forfeitPlayer(player_index) {
        const ret = wasm.wasmgame_forfeitPlayer(this.__wbg_ptr, player_index);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Get the semantic score for a specific card. Returns -1.0 if score is unavailable.
     * @param {string} card_name
     * @returns {number}
     */
    getCardSemanticScore(card_name) {
        const ptr0 = passStringToWasm0(card_name, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wasmgame_getCardSemanticScore(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * A read-only suggestion for local automation; dispatch still validates it.
     * @returns {any}
     */
    getDefaultSelectionCommand() {
        const ret = wasm.wasmgame_getDefaultSelectionCommand(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Read the embedded browsing index, or return None for an unbundled build.
     * @returns {string | undefined}
     */
    getEmbeddedCardCatalogIndexJson() {
        const ret = wasm.wasmgame_getEmbeddedCardCatalogIndexJson(this.__wbg_ptr);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        let v1;
        if (ret[0] !== 0) {
            v1 = getStringFromWasm0(ret[0], ret[1]).slice();
            wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        }
        return v1;
    }
    /**
     * Read one catalog route without inflating the complete source catalog.
     * @param {string} route
     * @returns {string | undefined}
     */
    getEmbeddedCardSourceJson(route) {
        const ptr0 = passStringToWasm0(route, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wasmgame_getEmbeddedCardSourceJson(this.__wbg_ptr, ptr0, len0);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        let v2;
        if (ret[0] !== 0) {
            v2 = getStringFromWasm0(ret[0], ret[1]).slice();
            wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        }
        return v2;
    }
    /**
     * Read only the identity fields needed by opening verification. This is
     * not a checkpoint export or an authorization to disclose a card's name.
     * @param {number} object_id
     * @returns {any}
     */
    getHiddenCardMetadata(object_id) {
        const ret = wasm.wasmgame_getHiddenCardMetadata(this.__wbg_ptr, object_id);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Return every matching object so duplicate positions remain detectable.
     * @param {number} owner
     * @param {number} position
     * @param {string} commitment
     * @returns {any}
     */
    getHiddenCardMetadataAtPosition(owner, position, commitment) {
        const ptr0 = passStringToWasm0(commitment, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wasmgame_getHiddenCardMetadataAtPosition(this.__wbg_ptr, owner, position, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Local metadata for hand hydration and reveal authorization; never a
     * recovery checkpoint and never authority to reveal another player's card.
     * @returns {any}
     */
    getHiddenCardState() {
        const ret = wasm.wasmgame_getHiddenCardState(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @param {string} request_json
     * @returns {any}
     */
    getPaymentActivationOptions(request_json) {
        const ptr0 = passStringToWasm0(request_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wasmgame_getPaymentActivationOptions(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Read-only metadata for the signed transport's disclosure boundary. It
     * never opens a card or changes the authoritative payment/continuation.
     * @param {any} command
     * @returns {any}
     */
    getPaymentDisclosureForCommand(command) {
        const ret = wasm.wasmgame_getPaymentDisclosureForCommand(this.__wbg_ptr, command);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * "I can act" stops for automation snapshots, whose pass-only menu never
     * computed eligibility. False only when no announcement is eligible even
     * with mana assumed; null leaves the answer to the payment analysis.
     * @returns {any}
     */
    getPriorityCanAct() {
        const ret = wasm.wasmgame_getPriorityCanAct(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @returns {any}
     */
    getRuntimeIdentityOrigin() {
        const ret = wasm.wasmgame_getRuntimeIdentityOrigin(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Get the current semantic threshold as percentage points.
     * @returns {number}
     */
    getSemanticThreshold() {
        const ret = wasm.wasmgame_getSemanticThreshold(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {string | undefined}
     */
    getSuggestedCardNameChoice() {
        const ret = wasm.wasmgame_getSuggestedCardNameChoice(this.__wbg_ptr);
        let v1;
        if (ret[0] !== 0) {
            v1 = getStringFromWasm0(ret[0], ret[1]).slice();
            wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        }
        return v1;
    }
    /**
     * @returns {boolean}
     */
    hasDayNight() {
        const ret = wasm.wasmgame_hasDayNight(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * @returns {boolean}
     */
    hasPriorityDecision() {
        const ret = wasm.wasmgame_hasPriorityDecision(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * Whether `object_id` is tracked by the mental-poker layer, who owns it,
     * and whether this engine can name it (opened here, privately or
     * publicly). Used to check that a forced public reveal or an
     * end-of-match disclosure opened every card it had to.
     * @param {bigint} object_id
     * @returns {any}
     */
    hiddenCardOpenState(object_id) {
        const ret = wasm.wasmgame_hiddenCardOpenState(this.__wbg_ptr, object_id);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Whether the rules let `viewer` look at `object_id` in its current zone
     * (CR 406.3 / 708.5 / 722.4), independent of ownership. Mental-poker
     * responders use this to decide whether a player may ask for an opening
     * of a hidden card from visible state alone: an owner may not look at its
     * own card an opponent exiled face down (Gonti, Praetor's Grasp), nor at
     * a face-down permanent it owns but does not control.
     * @param {bigint} object_id
     * @param {number} viewer
     * @returns {boolean}
     */
    hiddenObjectViewableBy(object_id, viewer) {
        const ret = wasm.wasmgame_hiddenObjectViewableBy(this.__wbg_ptr, object_id, viewer);
        return ret !== 0;
    }
    /**
     * @param {any} origin
     */
    initializeRuntimeIdentityOrigin(origin) {
        const ret = wasm.wasmgame_initializeRuntimeIdentityOrigin(this.__wbg_ptr, origin);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * @param {any} input
     */
    injectTranscriptRandomSeeds(input) {
        const ret = wasm.wasmgame_injectTranscriptRandomSeeds(this.__wbg_ptr, input);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Plan payments only for the card currently requested by an inspector.
     * @param {bigint} object_id
     * @param {number | null} [requested_ability]
     * @returns {any}
     */
    inspectorActions(object_id, requested_ability) {
        const ret = wasm.wasmgame_inspectorActions(this.__wbg_ptr, object_id, isLikeNone(requested_ability) ? Number.MAX_SAFE_INTEGER : (requested_ability) >>> 0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @returns {boolean}
     */
    isDaytime() {
        const ret = wasm.wasmgame_isDaytime(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * Return whether the query resolves to a locally known card name.
     * @param {string} query
     * @returns {boolean}
     */
    isKnownCardName(query) {
        const ptr0 = passStringToWasm0(query, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wasmgame_isKnownCardName(this.__wbg_ptr, ptr0, len0);
        return ret !== 0;
    }
    /**
     * @param {string} value
     * @returns {boolean}
     */
    isLegalCardNameChoice(value) {
        const ptr0 = passStringToWasm0(value, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wasmgame_isLegalCardNameChoice(this.__wbg_ptr, ptr0, len0);
        return ret !== 0;
    }
    /**
     * @returns {any}
     */
    lastAdvanceUntilDecisionPerf() {
        const ret = wasm.wasmgame_lastAdvanceUntilDecisionPerf(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Node pops consumed by the most recent analysis slice. Compared against
     * the budget that was requested, this separates search cost from the fixed
     * per-slice cost of rebuilding the menu.
     * @returns {number}
     */
    lastAnalysisSliceNodes() {
        const ret = wasm.wasmgame_lastAnalysisSliceNodes(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {any}
     */
    lastDispatchPerf() {
        const ret = wasm.wasmgame_lastDispatchPerf(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Return counters for the most recent `plan_mana_payment` call.
     * This is diagnostic-only and is safe to call after any dispatch.
     * @returns {any}
     */
    lastManaPaymentPerf() {
        const ret = wasm.wasmgame_lastManaPaymentPerf(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @returns {any}
     */
    lastReplayExecutionPerf() {
        const ret = wasm.wasmgame_lastReplayExecutionPerf(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @returns {any}
     */
    lastSnapshotPerf() {
        const ret = wasm.wasmgame_lastSnapshotPerf(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @returns {any}
     */
    lastWorkCounters() {
        const ret = wasm.wasmgame_lastWorkCounters(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Load explicit decks by card name. JS format: `string[][]` or
     * `{ decks: string[][], sideboards?: string[][] }`.
     *
     * Deck list index maps to player index.
     * Returns a JSON object with total and categorized failures:
     * `{ loaded, failed, failedBelowThreshold, failedToParse }`. Structured
     * payloads may set `preserveMissingDecks` to keep the existing deck for
     * players whose submitted list is empty (useful for local deck testing),
     * or `allowPartialDecks` to continue a local test after unresolved card
     * names while returning those names in the diagnostics result.
     * Unknown cards are skipped rather than aborting the entire load.
     * @param {any} decks_js
     * @returns {any}
     */
    loadDecks(decks_js) {
        const ret = wasm.wasmgame_loadDecks(this.__wbg_ptr, decks_js);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Replace game state with demo decks and no battlefield/stack state.
     */
    loadDemoDecks() {
        const ret = wasm.wasmgame_loadDemoDecks(this.__wbg_ptr);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * @param {number} player
     * @param {any} directive
     * @returns {any}
     */
    manabrewApplyDirective(player, directive) {
        const ret = wasm.wasmgame_manabrewApplyDirective(this.__wbg_ptr, player, directive);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Attach the Manabrew adapter to a match that was started elsewhere (a
     * Verified match starts through `startMatch` with committed decks, not
     * through `startManabrewMatch`).
     * @param {string} game_id
     * @param {Uint8Array} human_players
     * @param {boolean} verified
     */
    manabrewAttach(game_id, human_players, verified) {
        const ptr0 = passStringToWasm0(game_id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray8ToWasm0(human_players, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.wasmgame_manabrewAttach(this.__wbg_ptr, ptr0, len0, ptr1, len1, verified);
    }
    /**
     * The exact `manabrew-protocol` crate version (also the `@manabrew/protocol`
     * npm version) whose DTO shapes this adapter implements.
     * @returns {string}
     */
    manabrewProtocolCrateVersion() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.wasmgame_manabrewProtocolCrateVersion(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @returns {number}
     */
    manabrewProtocolVersion() {
        const ret = wasm.wasmgame_manabrewProtocolVersion(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * Deprecated alias for a spectator-safe typed view.
     * @returns {any}
     */
    manabrewPublicState() {
        const ret = wasm.wasmgame_manabrewPublicState(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @param {number} player
     * @param {number} prompt_id
     * @param {any} output
     * @returns {any}
     */
    manabrewRespond(player, prompt_id, output) {
        const ret = wasm.wasmgame_manabrewRespond(this.__wbg_ptr, player, prompt_id, output);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Verified matches replicate every engine change through a signed
     * transcript: the adapter stops answering forced decisions itself and the
     * host turns responses into commands with `manabrewTranslate`.
     * @param {boolean} enabled
     */
    manabrewSetVerified(enabled) {
        wasm.wasmgame_manabrewSetVerified(this.__wbg_ptr, enabled);
    }
    /**
     * Translate a Manabrew prompt response into the engine command it means,
     * without applying it. The host submits `dispatch` commands through its
     * own pipeline (signing, quorum, replay on every seat) and then asks for
     * the next view. `continue` answers need no command: the prompt advanced
     * locally.
     * @param {number} player
     * @param {number} prompt_id
     * @param {any} output
     * @returns {any}
     */
    manabrewTranslate(player, prompt_id, output) {
        const ret = wasm.wasmgame_manabrewTranslate(this.__wbg_ptr, player, prompt_id, output);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Build a typed player-specific view. Passing no viewer produces a spectator-safe public view.
     * @param {number | null} [viewer]
     * @returns {any}
     */
    manabrewView(viewer) {
        const ret = wasm.wasmgame_manabrewView(this.__wbg_ptr, isLikeNone(viewer) ? 0xFFFFFF : viewer);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Move a hand card onto the battlefield with the shared morph-style
     * face-down overlay. This is used by ported test harnesses that set up a
     * cast result directly when the UI has no payable cast action exposed.
     * @param {number} player_index
     * @param {bigint} object_id
     * @param {number} ward_generic_cost
     * @returns {bigint}
     */
    moveHandCardToBattlefieldFaceDown(player_index, object_id, ward_generic_cost) {
        const ret = wasm.wasmgame_moveHandCardToBattlefieldFaceDown(this.__wbg_ptr, player_index, object_id, ward_generic_cost);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return BigInt.asUintN(64, ret[0]);
    }
    /**
     * Construct a demo game with two players.
     */
    constructor() {
        const ret = wasm.wasmgame_new();
        this.__wbg_ptr = ret;
        WasmGameFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * Return a detailed, human-readable object snapshot for inspector UI.
     * @param {bigint} object_id
     * @returns {any}
     */
    objectDetails(object_id) {
        const ret = wasm.wasmgame_objectDetails(this.__wbg_ptr, object_id);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Read the active goaded designation of a battlefield object.
     * @param {bigint} object_id
     * @returns {boolean}
     */
    objectGoaded(object_id) {
        const ret = wasm.wasmgame_objectGoaded(this.__wbg_ptr, object_id);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return ret[0] !== 0;
    }
    /**
     * Read a public object's current mana value from its characteristic snapshot.
     *
     * Any face-up object in a public zone (CR 400.2) may be inspected: an
     * exiled modal double-faced card has its front face's mana value (CR 712.8).
     * @param {bigint} object_id
     * @returns {number}
     */
    objectManaValue(object_id) {
        const ret = wasm.wasmgame_objectManaValue(this.__wbg_ptr, object_id);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return ret[0] >>> 0;
    }
    /**
     * Report both-face identity and the back-face state of a battlefield object.
     * @param {bigint} object_id
     * @returns {any}
     */
    objectTransformState(object_id) {
        const ret = wasm.wasmgame_objectTransformState(this.__wbg_ptr, object_id);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @param {any} input
     * @returns {any}
     */
    pendingVerifiedHiddenLibraryPosition(input) {
        const ret = wasm.wasmgame_pendingVerifiedHiddenLibraryPosition(this.__wbg_ptr, input);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Inspect the active venture marker for one player.
     * @param {number} player_index
     * @returns {any}
     */
    playerDungeon(player_index) {
        const ret = wasm.wasmgame_playerDungeon(this.__wbg_ptr, player_index);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Parse/register the next batch of generated cards for startup warmup.
     * @param {number} _chunk_size
     * @returns {any}
     */
    preloadRegistryChunk(_chunk_size) {
        const ret = wasm.wasmgame_preloadRegistryChunk(this.__wbg_ptr, _chunk_size);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Incremental generated-registry preload status.
     * @returns {any}
     */
    preloadRegistryStatus() {
        const ret = wasm.wasmgame_preloadRegistryStatus(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @param {any} command
     * @returns {any}
     */
    previewCryptoRequirements(command) {
        const ret = wasm.wasmgame_previewCryptoRequirements(this.__wbg_ptr, command);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @param {any} draft_js
     * @returns {any}
     */
    previewCustomCard(draft_js) {
        const ret = wasm.wasmgame_previewCustomCard(this.__wbg_ptr, draft_js);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Optional, deferred presentation analysis; never part of publishing a snapshot.
     * @param {bigint} snapshot_id
     * @returns {any}
     */
    previewHandManaCosts(snapshot_id) {
        const ret = wasm.wasmgame_previewHandManaCosts(this.__wbg_ptr, snapshot_id);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @returns {string}
     */
    priorityAnalysisIdentity() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.wasmgame_priorityAnalysisIdentity(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @returns {boolean}
     */
    priorityAnalysisPending() {
        const ret = wasm.wasmgame_priorityAnalysisPending(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * Read-only profiling metadata for unresolved candidates in this exact job.
     * Opaque object IDs and consumed work expose neither card text nor speculative
     * legality, and querying this does not advance or reconstruct the snapshot.
     * @returns {any}
     */
    priorityAnalysisProgress() {
        const ret = wasm.wasmgame_priorityAnalysisProgress(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Install the public identity of a cryptographically verified shuffled
     * deck before replaying its command. No old-to-new permutation is accepted.
     * @param {any} input
     */
    queueVerifiedHiddenLibraryEpoch(input) {
        const ret = wasm.wasmgame_queueVerifiedHiddenLibraryEpoch(this.__wbg_ptr, input);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Queue a proof-verified public opening of a position created later in
     * this command. Private openings must continue through the ordinary API.
     * @param {any} input
     */
    queueVerifiedHiddenLibraryOpening(input) {
        const ret = wasm.wasmgame_queueVerifiedHiddenLibraryOpening(this.__wbg_ptr, input);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Called only after the peer adapter verifies a PUBLIC manifest/position
     * proof. Private owner lookups keep using revealHidden* alone. Hydrate the
     * retained announcement checkpoint, never replace it by the live game.
     * @param {any} input
     */
    recordVerifiedPublicHiddenOpening(input) {
        const ret = wasm.wasmgame_recordVerifiedPublicHiddenOpening(this.__wbg_ptr, input);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Register a compiler-produced card artifact in the parser-free engine.
     * @param {any} artifact_js
     */
    registerCompiledCardArtifact(artifact_js) {
        const ret = wasm.wasmgame_registerCompiledCardArtifact(this.__wbg_ptr, artifact_js);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Register one source group after the compiler module has produced its
     * typed artifacts. Artifact-local face IDs are remapped atomically into
     * this engine session, so unrelated groups cannot collide.
     * @param {any} source_js
     * @param {any} artifacts_js
     * @returns {any}
     */
    registerCompiledCardSourceArtifacts(source_js, artifacts_js) {
        const ret = wasm.wasmgame_registerCompiledCardSourceArtifacts(this.__wbg_ptr, source_js, artifacts_js);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @param {any} sources
     * @returns {any}
     */
    registerExternalCardSources(sources) {
        const ret = wasm.wasmgame_registerExternalCardSources(this.__wbg_ptr, sources);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @param {string} sources_json
     * @returns {string}
     */
    registerExternalCardSourcesJson(sources_json) {
        let deferred3_0;
        let deferred3_1;
        try {
            const ptr0 = passStringToWasm0(sources_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.wasmgame_registerExternalCardSourcesJson(this.__wbg_ptr, ptr0, len0);
            var ptr2 = ret[0];
            var len2 = ret[1];
            if (ret[3]) {
                ptr2 = 0; len2 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
        }
    }
    /**
     * @param {any} decks
     * @returns {any}
     */
    registerManabrewDeckSources(decks) {
        const ret = wasm.wasmgame_registerManabrewDeckSources(this.__wbg_ptr, decks);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Number of cards currently available in the registry.
     * @returns {number}
     */
    registrySize() {
        const ret = wasm.wasmgame_registrySize(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} handle
     * @returns {boolean}
     */
    releaseRuntimeSavepoint(handle) {
        const ret = wasm.wasmgame_releaseRuntimeSavepoint(this.__wbg_ptr, handle);
        return ret !== 0;
    }
    /**
     * Local worker results update presentation affordability only. These
     * references never become authoritative legal actions or bypass payment.
     * @param {any} references
     */
    rememberPriorityAffordability(references) {
        const ret = wasm.wasmgame_rememberPriorityAffordability(this.__wbg_ptr, references);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Reset game with custom player names and starting life.
     * @param {any} player_names
     * @param {number} starting_life
     * @param {number | null} [seed]
     */
    reset(player_names, starting_life, seed) {
        const ret = wasm.wasmgame_reset(this.__wbg_ptr, player_names, starting_life, isLikeNone(seed) ? Number.MAX_SAFE_INTEGER : (seed) >>> 0);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Prepare an empty match for puzzle/board-position zone imports.
     * @param {any} player_names
     * @param {number} starting_life
     * @param {number | null} [seed]
     */
    resetEmpty(player_names, starting_life, seed) {
        const ret = wasm.wasmgame_resetEmpty(this.__wbg_ptr, player_names, starting_life, isLikeNone(seed) ? Number.MAX_SAFE_INTEGER : (seed) >>> 0);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * @param {number} handle
     * @returns {any}
     */
    restoreRuntimeSavepoint(handle) {
        const ret = wasm.wasmgame_restoreRuntimeSavepoint(this.__wbg_ptr, handle);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * The signed transport calls this only after verifying/reopening an
     * already published payment envelope while restoring its accepted prefix.
     * It retains the exact command, without paying it a second time.
     * @param {any} command
     * @returns {any}
     */
    retainPaymentDisclosure(command) {
        const ret = wasm.wasmgame_retainPaymentDisclosure(this.__wbg_ptr, command);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @param {any} input
     * @returns {any}
     */
    revealHiddenObject(input) {
        const ret = wasm.wasmgame_revealHiddenObject(this.__wbg_ptr, input);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @param {any} input
     * @returns {any}
     */
    revealHiddenPosition(input) {
        const ret = wasm.wasmgame_revealHiddenPosition(this.__wbg_ptr, input);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @param {any} input
     * @returns {any}
     */
    revealHiddenPositions(input) {
        const ret = wasm.wasmgame_revealHiddenPositions(this.__wbg_ptr, input);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @param {any} input
     * @returns {any}
     */
    revealHiddenSlot(input) {
        const ret = wasm.wasmgame_revealHiddenSlot(this.__wbg_ptr, input);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @param {string | null} [exclude_name]
     * @returns {any}
     */
    sampleLoadedDeckSeed(exclude_name) {
        var ptr0 = isLikeNone(exclude_name) ? 0 : passStringToWasm0(exclude_name, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        var len0 = WASM_VECTOR_LEN;
        const ret = wasm.wasmgame_sampleLoadedDeckSeed(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Move a small random sample of the loaded deck into visible test zones.
     * This is intentionally separate from `loadDecks`: normal deck loading
     * must remain a clean match setup, while local deck tests benefit from a
     * playable board containing real cards from the selected deck.
     * @param {number} player_index
     * @returns {any}
     */
    seedLoadedDeckTestPosition(player_index) {
        const ret = wasm.wasmgame_seedLoadedDeckTestPosition(this.__wbg_ptr, player_index);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @param {number} player_index
     * @param {number} marker
     * @returns {any}
     */
    selectGrandMeleeStack(player_index, marker) {
        const ret = wasm.wasmgame_selectGrandMeleeStack(this.__wbg_ptr, player_index, marker);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Enable or disable the CR 803 attack-left/attack-right option.
     * @param {string | null} [direction]
     */
    setAttackDirection(direction) {
        var ptr0 = isLikeNone(direction) ? 0 : passStringToWasm0(direction, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        var len0 = WASM_VECTOR_LEN;
        const ret = wasm.wasmgame_setAttackDirection(this.__wbg_ptr, ptr0, len0);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Record an attacking band for the current combat.
     * @param {Array<any>} member_ids
     */
    setAttackingBand(member_ids) {
        const ret = wasm.wasmgame_setAttackingBand(this.__wbg_ptr, member_ids);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * @param {boolean} enabled
     */
    setAutoChooseSingleObjectDecisions(enabled) {
        wasm.wasmgame_setAutoChooseSingleObjectDecisions(this.__wbg_ptr, enabled);
    }
    /**
     * Toggle automatic cleanup discard (random cards).
     * @param {boolean} enabled
     */
    setAutoCleanupDiscard(enabled) {
        wasm.wasmgame_setAutoCleanupDiscard(this.__wbg_ptr, enabled);
    }
    /**
     * Set an explicit combat damage assignment for the next combat damage step.
     * @param {bigint} attacker_id
     * @param {bigint} recipient_id
     * @param {number} amount
     */
    setCombatDamageAssignment(attacker_id, recipient_id, amount) {
        wasm.wasmgame_setCombatDamageAssignment(this.__wbg_ptr, attacker_id, recipient_id, amount);
    }
    /**
     * Set a combat-damage assignment on behalf of the rules-defined chooser.
     * @param {number} assigning_player
     * @param {bigint} source_id
     * @param {bigint} recipient_id
     * @param {number} amount
     */
    setCombatDamageAssignmentForPlayer(assigning_player, source_id, recipient_id, amount) {
        const ret = wasm.wasmgame_setCombatDamageAssignmentForPlayer(this.__wbg_ptr, assigning_player, source_id, recipient_id, amount);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * @param {boolean} daytime
     * @returns {any}
     */
    setDaytime(daytime) {
        const ret = wasm.wasmgame_setDaytime(this.__wbg_ptr, daytime);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @param {boolean} enabled
     */
    setDeferredManaOptions(enabled) {
        wasm.wasmgame_setDeferredManaOptions(this.__wbg_ptr, enabled);
    }
    /**
     * @param {boolean} enabled
     */
    setDeferredPriorityAnalysis(enabled) {
        wasm.wasmgame_setDeferredPriorityAnalysis(this.__wbg_ptr, enabled);
    }
    /**
     * Enable or disable the CR 804 deploy-creatures option.
     * @param {boolean} enabled
     */
    setDeployCreatures(enabled) {
        wasm.wasmgame_setDeployCreatures(this.__wbg_ptr, enabled);
    }
    /**
     * Set a player's life total.
     * @param {number} player_index
     * @param {number} life
     */
    setLife(player_index, life) {
        const ret = wasm.wasmgame_setLife(this.__wbg_ptr, player_index, life);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Enable the CR 801 multiplayer option in current player-seat order.
     * @param {any} ranges
     */
    setLimitedRangeOfInfluence(ranges) {
        const ret = wasm.wasmgame_setLimitedRangeOfInfluence(this.__wbg_ptr, ranges);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Set local perspective explicitly.
     * @param {number} player_index
     */
    setPerspective(player_index) {
        const ret = wasm.wasmgame_setPerspective(this.__wbg_ptr, player_index);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Set the seating order for an empty puzzle, before staging objects.
     * @param {any} order_js
     */
    setPuzzleTurnOrder(order_js) {
        const ret = wasm.wasmgame_setPuzzleTurnOrder(this.__wbg_ptr, order_js);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Set the semantic similarity threshold for card addition (0..100%, 0 = off).
     * @param {number} threshold
     */
    setSemanticThreshold(threshold) {
        wasm.wasmgame_setSemanticThreshold(this.__wbg_ptr, threshold);
    }
    /**
     * Record one team's chosen within-team order for CR 805 simultaneous
     * choices, actions, and trigger placement.
     * @param {number} team
     * @param {any} order
     */
    setSharedTeamMemberOrder(team, order) {
        const ret = wasm.wasmgame_setSharedTeamMemberOrder(this.__wbg_ptr, team, order);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Enable or disable the CR 805 shared-team-turns option.
     * @param {boolean} enabled
     */
    setSharedTeamTurns(enabled) {
        const ret = wasm.wasmgame_setSharedTeamTurns(this.__wbg_ptr, enabled);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Configure explicit multiplayer teams as arrays of player indices.
     * @param {any} teams
     */
    setTeams(teams) {
        const ret = wasm.wasmgame_setTeams(this.__wbg_ptr, teams);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Return a JS object snapshot of public game state.
     * @returns {any}
     */
    snapshot() {
        const ret = wasm.wasmgame_snapshot(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Return game snapshot as pretty JSON.
     * @returns {string}
     */
    snapshotJson() {
        let deferred2_0;
        let deferred2_1;
        try {
            const ret = wasm.wasmgame_snapshotJson(this.__wbg_ptr);
            var ptr1 = ret[0];
            var len1 = ret[1];
            if (ret[3]) {
                ptr1 = 0; len1 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred2_0 = ptr1;
            deferred2_1 = len1;
            return getStringFromWasm0(ptr1, len1);
        } finally {
            wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
        }
    }
    /**
     * Populate an empty puzzle before running pregame or turn procedures.
     * This is a setup command, not a state or executable-program importer.
     * @param {any} cards_js
     * @returns {any}
     */
    stagePuzzleCardsToZones(cards_js) {
        const ret = wasm.wasmgame_stagePuzzleCardsToZones(this.__wbg_ptr, cards_js);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Stage emblems with compiled abilities before the puzzle's first decision.
     * @param {any} emblems_js
     */
    stagePuzzleEmblems(emblems_js) {
        const ret = wasm.wasmgame_stagePuzzleEmblems(this.__wbg_ptr, emblems_js);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Install validated planar decks for a puzzle before the first turn.
     * @param {any} decks_js
     */
    stagePuzzlePlanarDecks(decks_js) {
        const ret = wasm.wasmgame_stagePuzzlePlanarDecks(this.__wbg_ptr, decks_js);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * @param {any} config
     * @returns {any}
     */
    startManabrewMatch(config) {
        const ret = wasm.wasmgame_startManabrewMatch(this.__wbg_ptr, config);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Start a fully specified match from a synchronized lobby payload.
     * @param {any} config
     * @returns {any}
     */
    startMatch(config) {
        const ret = wasm.wasmgame_startMatch(this.__wbg_ptr, config);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @param {string} token
     * @param {number} _budget
     * @returns {any}
     */
    stepInspectorAnalysis(token, _budget) {
        const ptr0 = passStringToWasm0(token, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wasmgame_stepInspectorAnalysis(this.__wbg_ptr, ptr0, len0, _budget);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @param {string} token
     * @param {number} budget
     * @returns {any}
     */
    stepPaymentAnalysis(token, budget) {
        const ptr0 = passStringToWasm0(token, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wasmgame_stepPaymentAnalysis(this.__wbg_ptr, ptr0, len0, budget);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * False means cancelled/stale and null means this step changed nothing.
     * Otherwise it returns the cumulative confirmed actions; analysis_complete
     * distinguishes pending cards from proven unavailable cards.
     * @param {string} token
     * @param {number} budget
     * @returns {any}
     */
    stepPriorityAnalysis(token, budget) {
        const ptr0 = passStringToWasm0(token, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wasmgame_stepPriorityAnalysis(this.__wbg_ptr, ptr0, len0, budget);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Switch local perspective to the next player.
     * @returns {number}
     */
    switchPerspective() {
        const ret = wasm.wasmgame_switchPerspective(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return ret[0];
    }
    /**
     * Return the current UI state from the selected player perspective.
     * @returns {any}
     */
    uiState() {
        const ret = wasm.wasmgame_uiState(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @param {any} config
     * @returns {any}
     */
    validateManabrewMatchConfig(config) {
        const ret = wasm.wasmgame_validateManabrewMatchConfig(this.__wbg_ptr, config);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @param {any} config
     * @returns {any}
     */
    validateMatchConfig(config) {
        const ret = wasm.wasmgame_validateMatchConfig(this.__wbg_ptr, config);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Verify a player's end-of-match disclosure against this engine's
     * commitments and obligation ledger. The openings' deck-manifest and
     * ziffle proofs are verified by the caller first; this binds each
     * opening to the hidden card it must open and checks that card's
     * pending claims. Does not change state.
     *
     * Returns `{ missing: [objectId], violations: [message] }`: required
     * cards no opening covers, and openings whose card contradicts a claim.
     * @param {number} player_index
     * @param {any} openings
     * @returns {any}
     */
    verifyEndOfMatchDisclosure(player_index, openings) {
        const ret = wasm.wasmgame_verifyEndOfMatchDisclosure(this.__wbg_ptr, player_index, openings);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
}
if (Symbol.dispose) WasmGame.prototype[Symbol.dispose] = WasmGame.prototype.free;

/**
 * The card sources a list of Manabrew decks describes, in the shape
 * `registerExternalCardSources` takes. A host that compiles card source
 * outside the engine reads them here, so there is one reading of a deck card.
 * @param {any} decks
 * @returns {any}
 */
export function manabrewDeckSources(decks) {
    const ret = wasm.manabrewDeckSources(decks);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

/**
 * Printed defense for a battle face the adapter knows, by name.
 * @param {string} name
 * @returns {string | undefined}
 */
export function manabrewPrintedDefense(name) {
    const ptr0 = passStringToWasm0(name, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.manabrewPrintedDefense(ptr0, len0);
    let v2;
    if (ret[0] !== 0) {
        v2 = getStringFromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
    }
    return v2;
}

/**
 * Printed loyalty for a planeswalker face the adapter knows, by name.
 * @param {string} name
 * @returns {string | undefined}
 */
export function manabrewPrintedLoyalty(name) {
    const ptr0 = passStringToWasm0(name, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.manabrewPrintedLoyalty(ptr0, len0);
    let v2;
    if (ret[0] !== 0) {
        v2 = getStringFromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
    }
    return v2;
}

export function wasm_start() {
    wasm.wasm_start();
}
function __wbg_get_imports() {
    const import0 = {
        __proto__: null,
        __wbg_Error_3639a60ed15f87e7: function(arg0, arg1) {
            const ret = Error(getStringFromWasm0(arg0, arg1));
            return ret;
        },
        __wbg_Number_a3d737fd183f7dca: function(arg0) {
            const ret = Number(arg0);
            return ret;
        },
        __wbg_String_8564e559799eccda: function(arg0, arg1) {
            const ret = String(arg1);
            const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg___wbindgen_bigint_get_as_i64_3af6d4ca77193a4b: function(arg0, arg1) {
            const v = arg1;
            const ret = typeof(v) === 'bigint' ? v : undefined;
            getDataViewMemory0().setBigInt64(arg0 + 8 * 1, isLikeNone(ret) ? BigInt(0) : ret, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, !isLikeNone(ret), true);
        },
        __wbg___wbindgen_boolean_get_c3dd5c39f1b5a12b: function(arg0) {
            const v = arg0;
            const ret = typeof(v) === 'boolean' ? v : undefined;
            return isLikeNone(ret) ? 0xFFFFFF : ret ? 1 : 0;
        },
        __wbg___wbindgen_debug_string_07cb72cfcc952e2b: function(arg0, arg1) {
            const ret = debugString(arg1);
            const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg___wbindgen_in_2617fa76397620d3: function(arg0, arg1) {
            const ret = arg0 in arg1;
            return ret;
        },
        __wbg___wbindgen_is_bigint_d6a8167cac401b95: function(arg0) {
            const ret = typeof(arg0) === 'bigint';
            return ret;
        },
        __wbg___wbindgen_is_function_2f0fd7ceb86e64c5: function(arg0) {
            const ret = typeof(arg0) === 'function';
            return ret;
        },
        __wbg___wbindgen_is_null_066086be3abe9bb3: function(arg0) {
            const ret = arg0 === null;
            return ret;
        },
        __wbg___wbindgen_is_object_5b22ff2418063a9c: function(arg0) {
            const val = arg0;
            const ret = typeof(val) === 'object' && val !== null;
            return ret;
        },
        __wbg___wbindgen_is_string_eddc07a3efad52e6: function(arg0) {
            const ret = typeof(arg0) === 'string';
            return ret;
        },
        __wbg___wbindgen_is_undefined_244a92c34d3b6ec0: function(arg0) {
            const ret = arg0 === undefined;
            return ret;
        },
        __wbg___wbindgen_jsval_eq_403eaa3610500a25: function(arg0, arg1) {
            const ret = arg0 === arg1;
            return ret;
        },
        __wbg___wbindgen_jsval_loose_eq_1978f1e77b4bce62: function(arg0, arg1) {
            const ret = arg0 == arg1;
            return ret;
        },
        __wbg___wbindgen_number_get_dd6d69a6079f26f1: function(arg0, arg1) {
            const obj = arg1;
            const ret = typeof(obj) === 'number' ? obj : undefined;
            getDataViewMemory0().setFloat64(arg0 + 8 * 1, isLikeNone(ret) ? 0 : ret, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, !isLikeNone(ret), true);
        },
        __wbg___wbindgen_string_get_965592073e5d848c: function(arg0, arg1) {
            const obj = arg1;
            const ret = typeof(obj) === 'string' ? obj : undefined;
            var ptr1 = isLikeNone(ret) ? 0 : passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            var len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg___wbindgen_throw_9c75d47bf9e7731e: function(arg0, arg1) {
            throw new Error(getStringFromWasm0(arg0, arg1));
        },
        __wbg_call_add9e5a76382e668: function() { return handleError(function (arg0, arg1) {
            const ret = arg0.call(arg1);
            return ret;
        }, arguments); },
        __wbg_codePointAt_3afc55a811920a3c: function(arg0, arg1) {
            const ret = arg0.codePointAt(arg1 >>> 0);
            return ret;
        },
        __wbg_done_b1afd6201ac045e0: function(arg0) {
            const ret = arg0.done;
            return ret;
        },
        __wbg_entries_bb9843ba73dc70d6: function(arg0) {
            const ret = Object.entries(arg0);
            return ret;
        },
        __wbg_error_a6fa202b58aa1cd3: function(arg0, arg1) {
            let deferred0_0;
            let deferred0_1;
            try {
                deferred0_0 = arg0;
                deferred0_1 = arg1;
                console.error(getStringFromWasm0(arg0, arg1));
            } finally {
                wasm.__wbindgen_free(deferred0_0, deferred0_1, 1);
            }
        },
        __wbg_fromCodePoint_ac3a66d5b95b4ddf: function() { return handleError(function (arg0) {
            const ret = String.fromCodePoint(arg0 >>> 0);
            return ret;
        }, arguments); },
        __wbg_get_652f640b3b0b6e3e: function(arg0, arg1) {
            const ret = arg0[arg1 >>> 0];
            return ret;
        },
        __wbg_get_9cfea9b7bbf12a15: function() { return handleError(function (arg0, arg1) {
            const ret = Reflect.get(arg0, arg1);
            return ret;
        }, arguments); },
        __wbg_get_unchecked_be562b1421656321: function(arg0, arg1) {
            const ret = arg0[arg1 >>> 0];
            return ret;
        },
        __wbg_get_with_ref_key_6412cf3094599694: function(arg0, arg1) {
            const ret = arg0[arg1];
            return ret;
        },
        __wbg_instanceof_ArrayBuffer_eab9f28fbec23477: function(arg0) {
            let result;
            try {
                result = arg0 instanceof ArrayBuffer;
            } catch (_) {
                result = false;
            }
            const ret = result;
            return ret;
        },
        __wbg_instanceof_Map_10d4edf60fcf9327: function(arg0) {
            let result;
            try {
                result = arg0 instanceof Map;
            } catch (_) {
                result = false;
            }
            const ret = result;
            return ret;
        },
        __wbg_instanceof_Uint8Array_57d77acd50e4c44d: function(arg0) {
            let result;
            try {
                result = arg0 instanceof Uint8Array;
            } catch (_) {
                result = false;
            }
            const ret = result;
            return ret;
        },
        __wbg_isArray_c6c6ef8308995bcf: function(arg0) {
            const ret = Array.isArray(arg0);
            return ret;
        },
        __wbg_isSafeInteger_3c56c421a5b4cce4: function(arg0) {
            const ret = Number.isSafeInteger(arg0);
            return ret;
        },
        __wbg_iterator_9d68985a1d096fc2: function() {
            const ret = Symbol.iterator;
            return ret;
        },
        __wbg_keys_ee6179c15466c3ed: function(arg0) {
            const ret = Object.keys(arg0);
            return ret;
        },
        __wbg_length_0a6ce016dc1460b0: function(arg0) {
            const ret = arg0.length;
            return ret;
        },
        __wbg_length_87c21a708fcf5554: function(arg0) {
            const ret = arg0.length;
            return ret;
        },
        __wbg_length_ba3c032602efe310: function(arg0) {
            const ret = arg0.length;
            return ret;
        },
        __wbg_new_227d7c05414eb861: function() {
            const ret = new Error();
            return ret;
        },
        __wbg_new_2fad8ca02fd00684: function() {
            const ret = new Object();
            return ret;
        },
        __wbg_new_3baa8d9866155c79: function() {
            const ret = new Array();
            return ret;
        },
        __wbg_new_46ae4e4ff2a07a64: function() {
            const ret = new Map();
            return ret;
        },
        __wbg_new_8454eee672b2ba6e: function(arg0) {
            const ret = new Uint8Array(arg0);
            return ret;
        },
        __wbg_next_261c3c48c6e309a5: function(arg0) {
            const ret = arg0.next;
            return ret;
        },
        __wbg_next_aacee310bcfe6461: function() { return handleError(function (arg0) {
            const ret = arg0.next();
            return ret;
        }, arguments); },
        __wbg_now_4f457f10f864aec5: function() {
            const ret = Date.now();
            return ret;
        },
        __wbg_prototypesetcall_fd4050e806e1d519: function(arg0, arg1, arg2) {
            Uint8Array.prototype.set.call(getArrayU8FromWasm0(arg0, arg1), arg2);
        },
        __wbg_push_60a5366c0bb22a7d: function(arg0, arg1) {
            const ret = arg0.push(arg1);
            return ret;
        },
        __wbg_random_fc287e2ecb3e2805: function() {
            const ret = Math.random();
            return ret;
        },
        __wbg_set_5337f8ac82364a3f: function() { return handleError(function (arg0, arg1, arg2) {
            const ret = Reflect.set(arg0, arg1, arg2);
            return ret;
        }, arguments); },
        __wbg_set_6be42768c690e380: function(arg0, arg1, arg2) {
            arg0[arg1] = arg2;
        },
        __wbg_set_82f7a370f604db70: function(arg0, arg1, arg2) {
            const ret = arg0.set(arg1, arg2);
            return ret;
        },
        __wbg_set_f614f6a0608d1d1d: function(arg0, arg1, arg2) {
            arg0[arg1 >>> 0] = arg2;
        },
        __wbg_stack_3b0d974bbf31e44f: function(arg0, arg1) {
            const ret = arg1.stack;
            const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg_value_f852716acdeb3e82: function(arg0) {
            const ret = arg0.value;
            return ret;
        },
        __wbindgen_cast_0000000000000001: function(arg0) {
            // Cast intrinsic for `F64 -> Externref`.
            const ret = arg0;
            return ret;
        },
        __wbindgen_cast_0000000000000002: function(arg0) {
            // Cast intrinsic for `I64 -> Externref`.
            const ret = arg0;
            return ret;
        },
        __wbindgen_cast_0000000000000003: function(arg0, arg1) {
            // Cast intrinsic for `Ref(String) -> Externref`.
            const ret = getStringFromWasm0(arg0, arg1);
            return ret;
        },
        __wbindgen_cast_0000000000000004: function(arg0) {
            // Cast intrinsic for `U64 -> Externref`.
            const ret = BigInt.asUintN(64, arg0);
            return ret;
        },
        __wbindgen_init_externref_table: function() {
            const table = wasm.__wbindgen_externrefs;
            const offset = table.grow(4);
            table.set(0, undefined);
            table.set(offset + 0, undefined);
            table.set(offset + 1, null);
            table.set(offset + 2, true);
            table.set(offset + 3, false);
        },
    };
    return {
        __proto__: null,
        "./engine_bg.js": import0,
    };
}

const WasmGameFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_wasmgame_free(ptr, 1));

function addToExternrefTable0(obj) {
    const idx = wasm.__externref_table_alloc();
    wasm.__wbindgen_externrefs.set(idx, obj);
    return idx;
}

function debugString(val) {
    // primitive types
    const type = typeof val;
    if (type == 'number' || type == 'boolean' || val == null) {
        return  `${val}`;
    }
    if (type == 'string') {
        return `"${val}"`;
    }
    if (type == 'symbol') {
        const description = val.description;
        if (description == null) {
            return 'Symbol';
        } else {
            return `Symbol(${description})`;
        }
    }
    if (type == 'function') {
        const name = val.name;
        if (typeof name == 'string' && name.length > 0) {
            return `Function(${name})`;
        } else {
            return 'Function';
        }
    }
    // objects
    if (Array.isArray(val)) {
        const length = val.length;
        let debug = '[';
        if (length > 0) {
            debug += debugString(val[0]);
        }
        for(let i = 1; i < length; i++) {
            debug += ', ' + debugString(val[i]);
        }
        debug += ']';
        return debug;
    }
    // Test for built-in
    const builtInMatches = /\[object ([^\]]+)\]/.exec(toString.call(val));
    let className;
    if (builtInMatches && builtInMatches.length > 1) {
        className = builtInMatches[1];
    } else {
        // Failed to match the standard '[object ClassName]'
        return toString.call(val);
    }
    if (className == 'Object') {
        // we're a user defined class or Object
        // JSON.stringify avoids problems with cycles, and is generally much
        // easier than looping through ownProperties of `val`.
        try {
            return 'Object(' + JSON.stringify(val) + ')';
        } catch (_) {
            return 'Object';
        }
    }
    // errors
    if (val instanceof Error) {
        return `${val.name}: ${val.message}\n${val.stack}`;
    }
    // TODO we could test for more things here, like `Set`s and `Map`s.
    return className;
}

function getArrayU8FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint8ArrayMemory0().subarray(ptr / 1, ptr / 1 + len);
}

let cachedDataViewMemory0 = null;
function getDataViewMemory0() {
    if (cachedDataViewMemory0 === null || cachedDataViewMemory0.buffer.detached === true || (cachedDataViewMemory0.buffer.detached === undefined && cachedDataViewMemory0.buffer !== wasm.memory.buffer)) {
        cachedDataViewMemory0 = new DataView(wasm.memory.buffer);
    }
    return cachedDataViewMemory0;
}

function getStringFromWasm0(ptr, len) {
    return decodeText(ptr >>> 0, len);
}

let cachedUint8ArrayMemory0 = null;
function getUint8ArrayMemory0() {
    if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) {
        cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
    }
    return cachedUint8ArrayMemory0;
}

function handleError(f, args) {
    try {
        return f.apply(this, args);
    } catch (e) {
        const idx = addToExternrefTable0(e);
        wasm.__wbindgen_exn_store(idx);
    }
}

function isLikeNone(x) {
    return x === undefined || x === null;
}

function passArray8ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 1, 1) >>> 0;
    getUint8ArrayMemory0().set(arg, ptr / 1);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

function passStringToWasm0(arg, malloc, realloc) {
    if (realloc === undefined) {
        const buf = cachedTextEncoder.encode(arg);
        const ptr = malloc(buf.length, 1) >>> 0;
        getUint8ArrayMemory0().subarray(ptr, ptr + buf.length).set(buf);
        WASM_VECTOR_LEN = buf.length;
        return ptr;
    }

    let len = arg.length;
    let ptr = malloc(len, 1) >>> 0;

    const mem = getUint8ArrayMemory0();

    let offset = 0;

    for (; offset < len; offset++) {
        const code = arg.charCodeAt(offset);
        if (code > 0x7F) break;
        mem[ptr + offset] = code;
    }
    if (offset !== len) {
        if (offset !== 0) {
            arg = arg.slice(offset);
        }
        ptr = realloc(ptr, len, len = offset + arg.length * 3, 1) >>> 0;
        const view = getUint8ArrayMemory0().subarray(ptr + offset, ptr + len);
        const ret = cachedTextEncoder.encodeInto(arg, view);

        offset += ret.written;
        ptr = realloc(ptr, len, offset, 1) >>> 0;
    }

    WASM_VECTOR_LEN = offset;
    return ptr;
}

function takeFromExternrefTable0(idx) {
    const value = wasm.__wbindgen_externrefs.get(idx);
    wasm.__externref_table_dealloc(idx);
    return value;
}

let cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true, fatal: true });
cachedTextDecoder.decode();
const MAX_SAFARI_DECODE_BYTES = 2146435072;
let numBytesDecoded = 0;
function decodeText(ptr, len) {
    numBytesDecoded += len;
    if (numBytesDecoded >= MAX_SAFARI_DECODE_BYTES) {
        cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true, fatal: true });
        cachedTextDecoder.decode();
        numBytesDecoded = len;
    }
    return cachedTextDecoder.decode(getUint8ArrayMemory0().subarray(ptr, ptr + len));
}

const cachedTextEncoder = new TextEncoder();

if (!('encodeInto' in cachedTextEncoder)) {
    cachedTextEncoder.encodeInto = function (arg, view) {
        const buf = cachedTextEncoder.encode(arg);
        view.set(buf);
        return {
            read: arg.length,
            written: buf.length
        };
    };
}

let WASM_VECTOR_LEN = 0;

let wasmModule, wasmInstance, wasm;
function __wbg_finalize_init(instance, module) {
    wasmInstance = instance;
    wasm = instance.exports;
    wasmModule = module;
    cachedDataViewMemory0 = null;
    cachedUint8ArrayMemory0 = null;
    wasm.__wbindgen_start();
    return wasm;
}

async function __wbg_load(module, imports) {
    if (typeof Response === 'function' && module instanceof Response) {
        if (typeof WebAssembly.instantiateStreaming === 'function') {
            try {
                return await WebAssembly.instantiateStreaming(module, imports);
            } catch (e) {
                const validResponse = module.ok && expectedResponseType(module.type);

                if (validResponse && module.headers.get('Content-Type') !== 'application/wasm') {
                    console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve Wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n", e);

                } else { throw e; }
            }
        }

        const bytes = await module.arrayBuffer();
        return await WebAssembly.instantiate(bytes, imports);
    } else {
        const instance = await WebAssembly.instantiate(module, imports);

        if (instance instanceof WebAssembly.Instance) {
            return { instance, module };
        } else {
            return instance;
        }
    }

    function expectedResponseType(type) {
        switch (type) {
            case 'basic': case 'cors': case 'default': return true;
        }
        return false;
    }
}

function initSync(module) {
    if (wasm !== undefined) return wasm;


    if (module !== undefined) {
        if (Object.getPrototypeOf(module) === Object.prototype) {
            ({module} = module)
        } else {
            console.warn('using deprecated parameters for `initSync()`; pass a single object instead')
        }
    }

    const imports = __wbg_get_imports();
    if (!(module instanceof WebAssembly.Module)) {
        module = new WebAssembly.Module(module);
    }
    const instance = new WebAssembly.Instance(module, imports);
    return __wbg_finalize_init(instance, module);
}

async function __wbg_init(module_or_path) {
    if (wasm !== undefined) return wasm;


    if (module_or_path !== undefined) {
        if (Object.getPrototypeOf(module_or_path) === Object.prototype) {
            ({module_or_path} = module_or_path)
        } else {
            console.warn('using deprecated parameters for the initialization function; pass a single object instead')
        }
    }

    if (module_or_path === undefined) {
        module_or_path = new URL('engine_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };

// Ironsmith exact-build snapshot adapter
export const exactSnapshotBuildId = 'b1818abd034b7569d30b7ebcbe26ff5c1040ef22cf8fc3141f3c6d227a42aabc';
export const exactSnapshotLayout = {"globals":[{"name":"__ironsmith_snapshot_global_0","mutable":true}],"tables":[{"name":"__ironsmith_snapshot_table_0","kind":"function"},{"name":"__ironsmith_snapshot_table_1","kind":"reference"}]};
// Only the owning worker may replace an instance. Detach its old wrapper first.
export function replaceEngineInstance() {
    if (!wasmModule) throw new Error('Engine has not been initialized');
    WASM_VECTOR_LEN = 0;
    return __wbg_finalize_init(new WebAssembly.Instance(wasmModule, __wbg_get_imports()), wasmModule);
}
export function attachExactBuildGame(pointer) {
    const game = Object.create(WasmGame.prototype);
    game.__wbg_ptr = pointer >>> 0;
    WasmGameFinalization.register(game, game.__wbg_ptr, game);
    return game;
}
