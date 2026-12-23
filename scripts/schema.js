/* JS-01: Versioned persistence schema. Keep prior migrations intact. */
window.ManaMeldSchema = {
    "name": "p8riot.manameld.local",
    "version": 1,
    "stores": {
        "meta": {
            "keyPath": "key",
            "indexes": []
        },
        "settings": {
            "keyPath": "key",
            "indexes": []
        },
        "profiles": {
            "keyPath": "id",
            "indexes": [
                "archived"
            ]
        },
        "groups": {
            "keyPath": "id",
            "indexes": [
                "archived"
            ]
        },
        "presets": {
            "keyPath": "id",
            "indexes": [
                "kind"
            ]
        },
        "events": {
            "keyPath": "id",
            "indexes": [
                "status"
            ]
        },
        "decks": {
            "keyPath": "id",
            "indexes": [
                "ownerProfileId",
                "archived"
            ]
        },
        "deckRevisions": {
            "keyPath": "id",
            "indexes": [
                "deckId"
            ]
        },
        "cardIdentities": {
            "keyPath": "id",
            "indexes": [
                "normalizedName"
            ]
        },
        "cardPrintings": {
            "keyPath": "id",
            "indexes": [
                "identityId",
                "setCode"
            ]
        },
        "collectionItems": {
            "keyPath": "id",
            "indexes": [
                "ownerProfileId",
                "identityId",
                "printingId",
                "locationId"
            ]
        },
        "locations": {
            "keyPath": "id",
            "indexes": [
                "ownerProfileId"
            ]
        },
        "matches": {
            "keyPath": "id",
            "indexes": [
                "status",
                "updatedAt"
            ]
        },
        "matchActions": {
            "keyPath": "id",
            "indexes": [
                "matchId",
                "[matchId,seq]",
                "[matchId,branchId]"
            ]
        },
        "matchCheckpoints": {
            "keyPath": "id",
            "indexes": [
                "matchId"
            ]
        },
        "matchDrafts": {
            "keyPath": "id",
            "indexes": [
                "matchId"
            ]
        },
        "matchResults": {
            "keyPath": "id",
            "indexes": [
                "matchId"
            ]
        },
        "contentEntries": {
            "keyPath": "id",
            "indexes": [
                "packId",
                "category"
            ]
        },
        "contentPacks": {
            "keyPath": "id",
            "indexes": [
                "status"
            ]
        },
        "bookmarks": {
            "keyPath": "id",
            "indexes": [
                "kind"
            ]
        },
        "learningProgress": {
            "keyPath": "id",
            "indexes": [
                "profileId"
            ]
        },
        "customThemes": {
            "keyPath": "id",
            "indexes": []
        },
        "assets": {
            "keyPath": "id",
            "indexes": [
                "kind"
            ]
        },
        "importSessions": {
            "keyPath": "id",
            "indexes": [
                "status"
            ]
        },
        "importReceipts": {
            "keyPath": "id",
            "indexes": []
        }
    },
    "unique": [
        "matchActions:[matchId,seq]",
        "matchResults:matchId"
    ]
};
