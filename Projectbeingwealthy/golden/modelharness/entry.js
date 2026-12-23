// Puts the model layer on window so a browser test can drive it against a REAL
// IndexedDB. Test-only: nothing in the app imports this.
import * as store from "../../src/model/store.js";
import * as selectors from "../../src/model/selectors.js";
import * as reconcile from "../../src/model/reconcile.js";
import * as storageInterface from "../../src/model/storageInterface.js";
import * as indexedDbAdapter from "../../src/model/indexedDbAdapter.js";
import * as browserStorage from "../../src/model/browserStorage.js";
window.BW = { store, selectors, reconcile, storageInterface, indexedDbAdapter, browserStorage };
