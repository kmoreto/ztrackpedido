sap.ui.define([
  "sap/ui/core/mvc/Controller",
  "sap/ui/core/UIComponent",
  "sap/ui/model/json/JSONModel",
  "sap/m/MessageToast",
  "sap/m/Dialog",
  "sap/m/Button",
  "sap/m/Text",
  "sap/base/Log"
], function (Controller, UIComponent, JSONModel, MessageToast, Dialog, Button, Text, Log) {
  "use strict";
  return Controller.extend("trackpedido.controller.Detail", {
    onInit: function () {
      UIComponent.getRouterFor(this).getRoute("Detail").attachPatternMatched(this._onMatched, this);
      this.getView().setModel(new JSONModel({}), "detail");
      this.getView().addStyleClass("noLeftScroll");
    },

    onExit: function() {
      try { if (this._externalFooter) { this._externalFooter.destroy(); this._externalFooter = null; } } catch(e) { Log.warning('Destroy external footer failed: ' + e); }
    },

    _createExternalFooter: function() {
      var that = this;
      if (this._externalFooter) { return; }
      var create = function(){
        try {
          var oBar = new sap.m.Bar({
            contentLeft: [ new sap.m.Button({ icon: 'sap-icon://alert', press: function(){ that.onOpenSupplierAlerts(); } }) ],
            contentMiddle: [],
            contentRight: [
              new sap.m.Button({ text: 'Gerar Pedido', type: 'Emphasized', press: function(){ that.onOpenDeliveryDialog(); } }),
              new sap.m.Button({ text: 'Salvar DistribuiÃ§Ã£o', press: function(){ that.onSaveDistribuicao(); } }),
              new sap.m.Button({ text: 'Distribuir', type: 'Accept', press: function(){ that.onDistribuir(); } }),
              new sap.m.Button({ icon: 'sap-icon://ai', text: 'Sugerir', press: function(){ that.onSuggestQuantities(); } }),
              new sap.m.Button({ icon: 'sap-icon://product', text: 'Itens PO', press: function(){ that.onOpenDetailPo(); } }),
              new sap.m.Button({ icon: 'sap-icon://action', text: 'Abrir no SAP', press: function(){ that.onOpenInSap(); } })
            ]
          }).addStyleClass('externalFooterBar');
          try { oBar.placeAt(document.body); that._externalFooter = oBar; } catch(e2) { Log.warning('external footer placeAt failed: ' + e2); }
        } catch(e) { Log.info('createExternalFooter failed: ' + e); }
      };
      if (document && document.readyState === 'complete') {
        create();
      } else {
        // fallback: DOMContentLoaded or timeout
        document.addEventListener('DOMContentLoaded', function onDom(){ document.removeEventListener('DOMContentLoaded', onDom); try{ create(); } catch(e){} });
        setTimeout(function(){ try{ create(); } catch(e){} }, 500);
      }
    },

    _onMatched: function (oEvent) {
      var sPedidoId = oEvent.getParameter("arguments").PedidoId;
      var oModel = this.getOwnerComponent().getModel() || this.getView().getModel();
      var aPedidos = (oModel && oModel.getProperty("/pedidosPrincipais")) || [];

      var oPedido = aPedidos.find(function (o) {
        return String(o.pedidoId).trim() === String(sPedidoId).trim();
      });

      if (oPedido) {
        var oDetailData = Object.assign({}, oPedido);
        oDetailData.subsequentes = (oPedido.subsequentes || []).map(function (item) {
          return Object.assign({ qtdDistribuida: 0 }, item);
        });
        oDetailData.qtdRecebida = Number(oDetailData.qtdRecebida) || 0;
        oDetailData.qtdDistribuir = Number(oDetailData.qtdDistribuir) || oDetailData.qtdRecebida || 0;
        oDetailData.totalNaoTransferencias = oDetailData.subsequentes.reduce(function (acc, item) {
          var sTipo = String(item.tipo || "").toLowerCase();
          return acc + (sTipo.indexOf("transf") === -1 ? (Number(item.qtd) || 0) : 0);
        }, 0);
        oDetailData.totalDistribuida = oDetailData.subsequentes.reduce(function (acc, item) {
          return acc + (Number(item.qtdDistribuida) || 0);
        }, 0);
        this.getView().setModel(new JSONModel(oDetailData), "detail");
        this._computeCoverage(oDetailData.subsequentes);
        this._rebuildChartData(oDetailData.subsequentes);
      } else {
        console.warn("[trackpedido] pedido nao encontrado:", sPedidoId);
        this.getView().setModel(new JSONModel({ pedidoId: sPedidoId, subsequentes: [] }), "detail");
      }
    },
    fmtStatusState: function (s) {
      switch (s) {
        case "ABERTO": return "Warning";
        case "LIBERADO": return "Information";
        case "ENTREGUE": return "Success";
        default: return "None";
      }
    },

    onOpenInSap: function () { MessageToast.show("Abrir no SAP (placeholder)"); },
    onOpenDetailPo: function () {
      // navigate to the DetailPo view for the current pedido
      var oDetailModel = this.getView().getModel('detail');
      if (!oDetailModel) { MessageToast.show('Modelo detail nÃ£o disponÃ­vel'); return; }
      var sPedido = oDetailModel.getProperty('/pedidoId');
      if (!sPedido) { MessageToast.show('Pedido nÃ£o identificado'); return; }
      UIComponent.getRouterFor(this).navTo('DetailPo', { PedidoId: sPedido });
    },

    onOpenSupplierAlerts: function () {
      var oView = this.getView();
      var oDetail = oView.getModel('detail');
      var count = 0;
      try {
        count = Number(oDetail.getProperty('/alertsCount')) || 0;
      } catch (e) { count = 0; }
      if (!count) {
        try { count = (oDetail.getProperty('/subsequentes') || []).filter(function(it){ return it && it.alert; }).length; } catch(e) { count = 0; }
      }
      var sText = 'Alertas encontrados: ' + count;
      var oDlg = new Dialog({
        title: 'Alertas de Fornecedor',
        content: [ new Text({ text: sText }) ],
        beginButton: new Button({ text: 'Fechar', press: function () { oDlg.close(); } }),
        afterClose: function () { oDlg.destroy(); }
      });
      oDlg.open();
    },

    onOpenActionsDialog: function () {
      var that = this;
      if (this._pActionsDialog) { this._pActionsDialog.open(); return; }
      var oView = this.getView();
      // create dialog content
      var oDlg = new Dialog({
        title: 'AÃ§Ãµes',
        content: [
          new sap.m.VBox({ items: [
            new sap.m.Button({ text: 'Gerar Pedido', type: 'Emphasized', press: function(){ that.onOpenDeliveryDialog(); oDlg.close(); } }),
            new sap.m.Button({ text: 'Salvar DistribuiÃ§Ã£o', press: function(){ that.onSaveDistribuicao(); oDlg.close(); } }),
            new sap.m.Button({ text: 'Distribuir', type: 'Accept', press: function(){ that.onDistribuir(); oDlg.close(); } }),
            new sap.m.Button({ text: 'Sugerir', icon: 'sap-icon://ai', press: function(){ that.onSuggestQuantities(); oDlg.close(); } }),
            new sap.m.Button({ text: 'Itens PO', icon: 'sap-icon://product', press: function(){ that.onOpenDetailPo(); oDlg.close(); } }),
            new sap.m.Button({ text: 'Abrir no SAP', icon: 'sap-icon://action', press: function(){ that.onOpenInSap(); oDlg.close(); } })
          ]})
        ],
        beginButton: new Button({ text: 'Fechar', press: function(){ oDlg.close(); } }),
        afterClose: function(){ try { oDlg.destroy(); } catch(e){}; that._pActionsDialog = null; }
      });
      this._pActionsDialog = oDlg;
      oDlg.open();
    },

    onOpenDeliveryDialog: function () {
      var oView = this.getView();
      var oDetail = oView.getModel('detail');
      var sPedido = oDetail.getProperty('/pedidoId') || '';
      var oDlg = new Dialog({
        title: 'Gerar Pedido',
        content: [ new Text({ text: 'Deseja gerar o pedido a partir do pedido: ' + sPedido + ' ?' }) ],
        beginButton: new Button({ text: 'Confirmar', type: 'Emphasized', press: function () { MessageToast.show('Pedido gerado (simulado)'); oDlg.close(); } }),
        endButton: new Button({ text: 'Cancelar', press: function () { oDlg.close(); } }),
        afterClose: function () { oDlg.destroy(); }
      });
      oDlg.open();
    },

    onSuggestQuantities: function () {
      // lightweight placeholder: recompute coverage and suggest a simple distribution
        MessageToast.show('SugestÃµes Salvas mas nÃ£o Ativadas');
   
    },

    onSaveDistribuicao: function () {
      // lightweight local-save simulation for distribution values
      try {
        var oDetail = this.getView().getModel('detail');
        if (!oDetail) { MessageToast.show('Modelo detail nÃ£o disponÃ­vel'); return; }
        var aSubs = oDetail.getProperty('/subsequentes') || [];
        // create a deep copy snapshot of distributed quantities
        var snapshot = JSON.parse(JSON.stringify(aSubs.map(function(it){ return { pedidoId: it.pedidoId, qtdDistribuida: it.qtdDistribuida }; })));
        var meta = { savedAt: new Date().toISOString(), snapshot: snapshot };
        oDetail.setProperty('/lastSavedDistribution', meta);
        MessageToast.show('DistribuiÃ§Ã£o salva (simulada)');
        Log.info('DistribuiÃ§Ã£o snapshot saved: ' + JSON.stringify(meta));
      } catch (e) { Log.error('Erro ao salvar distribuiÃ§Ã£o: ' + e); MessageToast.show('Erro ao salvar distribuiÃ§Ã£o'); }
    },

    /* onAfterRendering removed: keep floating action in the footer toolbar as inline buttons */

    onSubsequentePress: function(oEvent) {
      // when a row is clicked, open DetailPo and set the detail model to the clicked subsequente
      var oItem = oEvent.getParameter('listItem') || oEvent.getSource();
      var oCtx = oItem.getBindingContext('detail');
      if (!oCtx) { MessageToast.show('Contexto nÃ£o encontrado'); return; }
      var oData = oCtx.getObject();
      // ensure detail model on view is set to include the clicked subsequente as subsequentes array
      var oDetailModel = this.getView().getModel('detail');
      // create a shallow copy with subsequentes containing only the clicked item
      var copy = Object.assign({}, oDetailModel.getData());
      // set copy to reflect the clicked subsequente as current PO (so DetailPo shows it)
      copy.pedidoId = oData.pedidoId || copy.pedidoId;
      copy.subsequentes = [ oData ];
      // set to named 'detail' model for consumption by DetailPo
      this.getView().getModel('detail').setData(copy);
      // navigate using the clicked subsequente's pedidoId so DetailPo route matches the item
      var sChildPedido = oData.pedidoId || copy.pedidoId;
      UIComponent.getRouterFor(this).navTo('DetailPo', { PedidoId: sChildPedido });
    },
    onOpenDocRelacionado: function (oEvent) { MessageToast.show("Abrir documento: " + oEvent.getSource().getText()); },
    onNavBack: function () { UIComponent.getRouterFor(this).navTo("List", {}, true); },

    onDistribuir: function () {
      // Hardened distribution: validate, update model, recompute totals and force chart refresh
      var oView = this.getView();
      var oDetail = oView.getModel("detail");
      var iToDistribute = Math.max(0, Number(oDetail.getProperty("/qtdDistribuir")) || 0);
      var aSubs = oDetail.getProperty("/subsequentes") || [];
      var aTargets = aSubs.filter(function (it) { return it && it.tipo && String(it.tipo).toLowerCase().indexOf('transf') !== -1; });
      var n = aTargets.length;
      if (n === 0 || iToDistribute <= 0) {
        MessageToast.show("Nenhuma quantidade para distribuir ou nenhum item de transferÃªncia.");
        return;
      }
      // validate against available received quantity
      var totalReceived = Number(oDetail.getProperty('/qtdRecebida')) || 0;
      var alreadyDistributed = aSubs.reduce(function(acc, it){ return acc + (Number(it.qtdDistribuida)||0); }, 0);
      var available = Math.max(0, totalReceived - alreadyDistributed);
      if (iToDistribute > available) {
        MessageToast.show('Quantidade a distribuir maior que disponÃ­vel. SerÃ¡ aplicada apenas a quantidade disponÃ­vel: ' + available);
        iToDistribute = available;
      }
      // integer split among targets
      var base = Math.floor(iToDistribute / n);
      var rem = iToDistribute % n;
      var idx = 0;
      aSubs = aSubs.map(function (it) {
        if (it && it.tipo && String(it.tipo).toLowerCase().indexOf('transf') !== -1) {
          var add = base + (idx < rem ? 1 : 0);
          idx++;
          // overwrite previous distributed value (assumption: distribution replaces previous allocation)
          it.qtdDistribuida = add;
        } else {
          it.qtdDistribuida = it.qtdDistribuida || 0;
        }
        return it;
      });
      // update model and derived values
      oDetail.setProperty('/subsequentes', aSubs);
      this._computeCoverage(aSubs);
      var totalDistribuidaAfter = aSubs.reduce(function(acc, it){ return acc + (Number(it.qtdDistribuida)||0); }, 0);
      oDetail.setProperty('/totalDistribuida', totalDistribuidaAfter);
      // rebuild aggregated chart data (pedido-level) and force VizFrame refresh
      try {
        this._rebuildChartData(aSubs);
        // helpful debug log for chartData
        try { Log.info('chartData after distribuir: ' + JSON.stringify(oDetail.getProperty('/chartData'))); } catch(eLog) {}
      } catch (ex) { Log.error('Erro ao montar chartData agregado: ' + ex); }
      MessageToast.show('DistribuiÃ§Ã£o aplicada: ' + iToDistribute + ' distribuÃ­dos em ' + n + ' itens.');
    }

    , onQtdRecebidaChange: function(oEvent) {
      // garante que o valor digitado seja numÃ©rico e atualiza chart
      var v = Number(oEvent.getParameter('value')) || 0;
      var oDetail = this.getView().getModel('detail');
      oDetail.setProperty('/qtdRecebida', v);
      // reconstruir chart data e recalcular cobertura (se necessÃ¡rio)
      var aSubs = oDetail.getProperty('/subsequentes') || [];
      this._computeCoverage(aSubs);
      this._rebuildChartData(aSubs);
    }

    , _computeCoverage: function(aSubs) {
      try {
        var oDetail = this.getView().getModel('detail');
        aSubs = aSubs || oDetail.getProperty('/subsequentes') || [];
        // para cada item, calcular cobertura atual e futura (em dias)
        aSubs.forEach(function(it){
          var estoque = Number(it.estoque) || 0;
          var demanda15 = Number(it.demanda15) || 0;
          var qtdDistrib = Number(it.qtdDistribuida) || 0;
          if (demanda15 > 0) {
            // demanda mÃ©dia diÃ¡ria = demanda15 / 15
            var daily = demanda15 / 15.0;
            it.coberturaAtual = +(estoque / daily).toFixed(1);
            it.coberturaFutura = +((estoque + qtdDistrib) / daily).toFixed(1);
          } else {
            it.coberturaAtual = null;
            it.coberturaFutura = null;
          }
        });
        // gravar alteraÃ§Ãµes
        oDetail.setProperty('/subsequentes', aSubs);
      } catch (e) {
        Log.error('Erro ao calcular cobertura: ' + e);
      }
    }
    , _rebuildChartData: function(aSubs) {
      try {
        var oDetail = this.getView().getModel('detail');
        aSubs = aSubs || oDetail.getProperty('/subsequentes') || [];
        // aggregate to pedido-level: pedidoId is in root model
        var pedidoId = oDetail.getProperty('/pedidoId') || '';
        var totalNaoTrans = aSubs.reduce(function(acc, it){ return acc + ((it && it.tipo && String(it.tipo).toLowerCase().indexOf('transf')===-1) ? (Number(it.qtd)||0) : 0); }, 0);
        var totalRec = Number(oDetail.getProperty('/qtdRecebida')) || 0;
        var totalDist = aSubs.reduce(function(acc, it){ return acc + (Number(it.qtdDistribuida)||0); }, 0);
        var totalArma = Math.max(0, totalRec - totalDist);
        var agg = [{ pedidoId: pedidoId, qtdPedida: totalNaoTrans, qtdRecebida: totalRec, qtdDistribuida: totalDist, qtdArmazenada: totalArma }];
        // normalize and deduplicate: trim pedidoId and aggregate if duplicates
        var map = {};
        (agg || []).forEach(function(it){
          if (!it || !it.pedidoId) { return; }
          var key = String(it.pedidoId).trim();
          if (!key) { return; }
          if (!map[key]) {
            map[key] = { pedidoId: key, qtdPedida: 0, qtdRecebida: 0, qtdDistribuida: 0, qtdArmazenada: 0 };
          }
          map[key].qtdPedida += Number(it.qtdPedida) || 0;
          map[key].qtdRecebida += Number(it.qtdRecebida) || 0;
          map[key].qtdDistribuida += Number(it.qtdDistribuida) || 0;
          map[key].qtdArmazenada += Number(it.qtdArmazenada) || 0;
        });
        var cleaned = Object.keys(map).map(function(k){ return map[k]; });
          oDetail.setProperty('/chartData', cleaned);
          try { 
            var vf = this.getView().byId('idVizFrame');
            if (vf) {
              var props = {
                general: { title: { visible: true, text: 'Title of Chart' } },
                plotArea: { stacking: false, dataShape: 'bars', window: { start: 0, end: 1 }, gap: 0.6 },
                legend: { visible: true }
              };
              try { vf.setVizProperties(props); } catch(eVP) { Log.info('setVizProperties error: ' + eVP); }
            }
          } catch(eSet) { Log.info('setVizProperties failed: ' + eSet); }
  try { Log.info('rebuildChartData: chartData length=' + (cleaned || []).length); } catch(e){}
  try { Log.info('chartData count: ' + ((cleaned || []).length)); } catch(eToast) {}
  try { oDetail.setProperty('/chartDataCount', (cleaned || []).length); } catch(eCount){}
  try { oDetail.setProperty('/chartDataString', JSON.stringify((cleaned || []), null, 2)); } catch(eStr){}
        // attempt to refresh VizFrame control binding
        try {
          var vf = this.getView().byId('idVizFrame');
          if (vf) {
            // temporarily assign a fresh JSONModel with only chartData to force a clean rebind
            try {
              var JSONModelCtor = sap.ui.require('sap/ui/model/json/JSONModel');
              if (JSONModelCtor) {
                var tmpModel = new JSONModelCtor({ chartData: cleaned });
                // set on vizframe as named 'detail' to match dataset binding and force refresh
                vf.setModel(tmpModel, 'detail');
                // after a short delay restore the original detail model on the vizframe
                (function(self, vfRef, originalModel){
                  setTimeout(function(){
                    try { vfRef.setModel(originalModel, 'detail');
                    // attempt a final vizUpdate
                    if (typeof vfRef.vizUpdate === 'function') { try { vfRef.vizUpdate(); } catch(eu2) { Log.info('vizUpdate restore failed: ' + eu2); } }
                    } catch(eRestore) { Log.info('restore model failed: ' + eRestore); }
                  }, 120);
                })(this, vf, oDetail);
              }
            } catch(eTmpAssign) { Log.info('tmp model assign to VizFrame failed: ' + eTmpAssign); }
            // refresh dataset binding if available
            var ds = (typeof vf.getDataset === 'function') ? vf.getDataset() : null;
            if (ds) {
              var b = (typeof ds.getBinding === 'function') ? ds.getBinding('data') : null;
              if (b && typeof b.refresh === 'function') { b.refresh(); }
            }
            if (typeof vf.vizUpdate === 'function') { try { vf.vizUpdate(); } catch(eu) { Log.info('vizUpdate failed: ' + eu); } }
            if (typeof vf.invalidate === 'function') { try { vf.invalidate(); } catch(ei) { Log.info('invalidate failed: ' + ei); } }
          }
        } catch(refreshErr) { Log.info('VizFrame refresh skipped: ' + refreshErr); }
      } catch (e) { Log.error('Erro _rebuildChartData: ' + e); }
    }
  });
});




