// Importing this file registers the built-in renderers. A later slice adds its own import line here
// (or imports its own module from the router wiring); the shell itself never changes.
import "./ProfitAndLossRenderer.js";
import "../../statements/register.js";
import "../../parties/register.js";
// sales-stock before ledger: both register "transactions"; the ledger's list (rows open their document) wins.
import "../../sales-stock/register.js";
import "../../ledger/register.js";
