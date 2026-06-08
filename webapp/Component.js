// trackpedido/Component.js
sap.ui.define(["sap/ui/core/UIComponent", "sap/ui/model/json/JSONModel"], function (UIComponent, JSONModel) {
  "use strict";
  return UIComponent.extend("trackpedido.Component", {
    metadata: { manifest: "json" },
    init: function () {
      var that = this;
      UIComponent.prototype.init.apply(this, arguments);

      // Load local mockdata explicitly so deep-links in the FLP find the data model
      var oModel = new JSONModel();
      // Resolve the mock data URL relative to the application namespace so it works inside the FLP
      try {
        var sUrl = sap.ui.require.toUrl("trackpedido/localService/mockdata.json");
        console.log("[trackpedido] resolved mockdata URL:", sUrl);
        oModel.loadData(sUrl, null, true);
      } catch (e) {
        // fallback to relative path if toUrl is not available
        console.log("[trackpedido] sap.ui.require.toUrl failed, falling back to relative path");
        oModel.loadData("localService/mockdata.json", null, true);
      }
      var started = false;
      var finishInit = function() {
        if (started) { return; }
        started = true;
        try {
          that.setModel(oModel);
        } catch (e) { /* ignore */ }
        // now initialize router and handle startup parameters
        that.getRouter().initialize();
        var cd = that.getComponentData && that.getComponentData();
        var sp = (cd && cd.startupParameters) || {};
        var pid = sp.PedidoId && sp.PedidoId[0];
        if (pid) {
          try { that.getRouter().navTo("Detail", { PedidoId: pid }); } catch (e) { /* ignore nav errors */ }
        }
      };

      oModel.attachRequestCompleted(function (oEvt) {
        try { console.log('[trackpedido] mockdata loaded, keys:', Object.keys(oModel.getData() || {})); } catch(e){}
        finishInit();
      });
      oModel.attachRequestFailed(function (oEvt) {
        try { console.error('[trackpedido] mockdata load failed', oEvt); } catch(e){}
        finishInit();
      });
      // timeout guard: if nothing happened within 1s, proceed
      setTimeout(function(){ finishInit(); }, 1000);
      
    }
  });
});
