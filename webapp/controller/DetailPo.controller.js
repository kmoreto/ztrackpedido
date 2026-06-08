sap.ui.define([
  "sap/ui/core/mvc/Controller",
  "sap/ui/core/Fragment",
  "sap/ui/model/json/JSONModel",
  "sap/m/Dialog",
  "sap/m/Button",
  "sap/m/Text"
], function (Controller, Fragment, JSONModel, Dialog, Button, Text) {
  "use strict";
  return Controller.extend("trackpedido.controller.DetailPo", {
    onInit: function () {
      var oRouter = sap.ui.core.UIComponent.getRouterFor(this);
      oRouter.getRoute('DetailPo').attachPatternMatched(this._onRouteMatched, this);
    },

    onNavBack: function () {
      var oRouter = sap.ui.core.UIComponent.getRouterFor(this);
      oRouter.navTo('List', {}, true);
    },

    onItemPress: function (oEvent) {
      var oCtx = oEvent.getParameter('listItem').getBindingContext('detail');
      var oData = oCtx.getObject();
      // build and open a simple dialog showing more details
      var sText = 'Produto: ' + (oData.produto || '') + '\n' +
        'Descrição: ' + (oData.descricaoProduto || '') + '\n' +
        'Qtd Pedida: ' + (oData.qtd || 0) + '\n' +
        'Qtd Distribuída: ' + (oData.qtdDistribuida || 0) + '\n' +
        'Demanda(15d): ' + (oData.demanda15 || 0) + '\n' +
        'Estoque: ' + (oData.estoque || 0);
      var oDialog = new Dialog({
        title: 'Detalhes do Item',
        content: [ new Text({ text: sText }) ],
        beginButton: new Button({ text: 'Fechar', press: function () { oDialog.close(); } }),
        afterClose: function () { oDialog.destroy(); }
      });
      oDialog.open();
    },

    onDistribuirPo: function() {
      var oView = this.getView();
      var oDetail = oView.getModel('detail');
      if (!oDetail) { return; }
      var iToDist = Math.max(0, Number(oDetail.getProperty('/qtdDistribuir')) || 0);
      var aItems = oDetail.getProperty('/subsequentes') || [];
      var n = aItems.length;
      if (n === 0 || iToDist <= 0) { sap.m.MessageToast.show('Nada para distribuir'); return; }
      var base = Math.floor(iToDist / n);
      var rem = iToDist % n;
      var idx = 0;
      aItems = aItems.map(function(it){
        it.qtdDistribuida = base + (idx < rem ? 1 : 0);
        idx++; return it;
      });
      oDetail.setProperty('/subsequentes', aItems);
      oDetail.setProperty('/totalDistribuida', aItems.reduce(function(acc,it){ return acc + (Number(it.qtdDistribuida)||0); }, 0));
      sap.m.MessageToast.show('Distribuição aplicada: ' + iToDist);
    },

    _onRouteMatched: function(oEvt) {
      var sPedidoId = oEvt.getParameter('arguments').PedidoId;
      var that = this;
      // if the named model already matches, nothing to do
      var oDetail = this.getView().getModel('detail');
      if (oDetail && oDetail.getProperty('/pedidoId') === sPedidoId) { return; }
      // load detailpo.json from localService
      var sUrl = sap.ui.require.toUrl('trackpedido') + '/localService/detailpo.json';
      jQuery.getJSON(sUrl).done(function(data){
        var arr = data.detailPO || [];
        var found = arr.find(function(d){ return d.pedidoId === sPedidoId; });
        if (found) {
          // try to find existing distributed qty for this subsequente in the root model
          var aPrincipais = that.getView().getModel().getProperty('/pedidosPrincipais') || [];
          var existingDist = 0;
          for (var i = 0; i < aPrincipais.length; i++) {
            var p = aPrincipais[i];
            if (p.subsequentes && Array.isArray(p.subsequentes)) {
              var sf = p.subsequentes.find(function(s){ return s.pedidoId === sPedidoId; });
              if (sf && sf.qtdDistribuida !== undefined) { existingDist = Number(sf.qtdDistribuida) || 0; break; }
            }
          }
          var detailObj = {
            pedidoId: found.pedidoId,
            descricao: found.items && found.items[0] && found.items[0].produtoName ? found.items[0].produtoName : '',
            subsequentes: (found.items || []).map(function(it){ return {
              pedidoId: found.pedidoId,
              descricao: it.produtoName || '',
              tipo: 'Produto',
              destino: '',
              status: '',
              qtd: it.qtd || 0,
              estoque: it.estoque || 0,
              demanda15: it.demanda15 || 0,
              unid: it.unid || '',
              produtoId: it.produtoId || '',
              produtoName: it.produtoName || '',
              qtdDistribuida: existingDist
            }; })
          };
          that.getView().setModel(new JSONModel(detailObj), 'detail');
        } else {
          if (!that.getView().getModel('detail')) { that.getView().setModel(new JSONModel({ subsequentes: [] }), 'detail'); }
        }
      }).fail(function(){
        if (!that.getView().getModel('detail')) { that.getView().setModel(new JSONModel({ subsequentes: [] }), 'detail'); }
      });
    },

    fmtNumber: function (v) {
      return (Number(v) || 0).toString();
    }
  });
});
