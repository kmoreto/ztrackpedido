sap.ui.define([
  "sap/ui/core/mvc/Controller",
  "sap/ui/model/Filter",
  "sap/ui/model/FilterOperator",
  "sap/ui/core/UIComponent"
], function (Controller, Filter, FilterOperator, UIComponent) {
  "use strict";
  return Controller.extend("trackpedido.controller.List", {
    onApplyFilters: function () {
      const sStatus = this.byId("selStatus").getSelectedKey();
      const sTipo = this.byId("selTipo").getSelectedKey();
      const oDate = this.byId("drsData");
      const aFilters = [];

      if (sStatus) aFilters.push(new Filter("status", FilterOperator.EQ, sStatus));
      if (sTipo) aFilters.push(new Filter("tipo", FilterOperator.EQ, sTipo));
      if (oDate.getDateValue()) {
        aFilters.push(new Filter("dataCriacao", FilterOperator.BT, oDate.getDateValue(), oDate.getSecondDateValue()));
      }
      this.byId("tblPedidos").getBinding("items").filter(aFilters);
    },

    onClearFilters: function () {
      this.byId("selStatus").setSelectedKey("");
      this.byId("selTipo").setSelectedKey("");
      this.byId("drsData").setDateValue(null);
      this.byId("drsData").setSecondDateValue(null);
      this.byId("tblPedidos").getBinding("items").filter([]);
    },

    onRefresh: function () { this.getView().getModel().refresh(true); },

    fmtStatusState: function (s) {
      switch (s) {
        case "ABERTO": return "Warning";
        case "LIBERADO": return "Information";
        case "ENTREGUE": return "Success";
        default: return "None";
      }
    },

    onItemPress: function (oEvent) {
      const oItem = oEvent.getParameter("listItem");
      const sId = oItem.getBindingContext().getProperty("pedidoId");
      UIComponent.getRouterFor(this).navTo("Detail", { PedidoId: sId });
    }
  });
});
