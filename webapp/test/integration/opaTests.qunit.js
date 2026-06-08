/* global QUnit */
QUnit.config.autostart = false;

sap.ui.require(["trackpedido/test/integration/AllJourneys"
], function () {
	QUnit.start();
});
